use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex, OnceLock, Weak};
use std::time::{Duration, Instant};

use tauri::http::{Request, Response};
use tauri::UriSchemeResponder;
use tokio::sync::Mutex as AsyncMutex;

pub const SCHEME: &str = "ymstream";

const BLOCK: usize = 256 * 1024;
const CACHE_BYTES: usize = 24 * 1024 * 1024;
const ECONOMY_CACHE_BYTES: usize = 4 * 1024 * 1024;
const MAX_ENTRIES: usize = 128;
const WARM_BYTES: usize = 768 * 1024;
const TTL: Duration = Duration::from_secs(600);

#[derive(Clone)]
struct Chunk {
    url: String,
    start: usize,
    total: usize,
    mime: String,
    body: Arc<Vec<u8>>,
    at: Instant,
}

impl Chunk {
    fn contains(&self, url: &str, offset: usize) -> bool {
        self.url == url
            && self.at.elapsed() < TTL
            && offset >= self.start
            && offset - self.start < self.body.len()
    }

    fn end(&self) -> usize {
        self.start + self.body.len()
    }
}

#[derive(Default)]
struct BlockGate {
    failed: AsyncMutex<bool>,
}

#[derive(Default)]
struct Cache {
    chunks: VecDeque<Chunk>,
    gates: HashMap<(String, usize), Weak<BlockGate>>,
    streams: VecDeque<(String, StreamSlot)>,
    bytes: usize,
    economy: bool,
    generation: u64,
}

impl Cache {
    fn get(&mut self, url: &str, start: usize) -> Option<Chunk> {
        let index = self
            .chunks
            .iter()
            .rposition(|chunk| chunk.contains(url, start))?;
        let hit = self.chunks.remove(index)?;
        self.chunks.push_back(hit.clone());
        Some(hit)
    }

    fn total(&self, url: &str) -> Option<usize> {
        self.chunks
            .iter()
            .rev()
            .find(|chunk| chunk.url == url && chunk.at.elapsed() < TTL)
            .map(|chunk| chunk.total)
    }

    fn budget(&self) -> usize {
        if self.economy {
            ECONOMY_CACHE_BYTES
        } else {
            CACHE_BYTES
        }
    }

    fn set_economy(&mut self, enabled: bool) {
        self.economy = enabled;
        self.trim();
    }

    fn trim(&mut self) {
        while self.bytes > self.budget() || self.chunks.len() > MAX_ENTRIES {
            let Some(old) = self.chunks.pop_front() else {
                break;
            };
            self.bytes -= old.body.len();
        }
    }

    fn insert(&mut self, chunk: Chunk) {
        let size = chunk.body.len();
        if size == 0 || size > self.budget() {
            return;
        }
        self.chunks.retain(|existing| {
            let stale = existing.at.elapsed() >= TTL
                || (existing.url == chunk.url
                    && (existing.total != chunk.total
                        || (existing.start < chunk.end() && existing.end() > chunk.start)));
            if stale {
                self.bytes -= existing.body.len();
            }
            !stale
        });
        self.bytes += size;
        self.chunks.push_back(chunk);
        self.trim();
    }

    fn gate(&mut self, url: &str, start: usize) -> Arc<BlockGate> {
        self.gates.retain(|_, gate| gate.strong_count() > 0);
        let slot = self.gates.entry((url.to_owned(), start)).or_default();
        if let Some(lock) = slot.upgrade() {
            return lock;
        }
        let lock = Arc::new(BlockGate::default());
        *slot = Arc::downgrade(&lock);
        lock
    }
}

fn cache() -> &'static Mutex<Cache> {
    static CACHE: OnceLock<Mutex<Cache>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(Cache::default()))
}

fn http() -> Option<reqwest::Client> {
    static CLIENT: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .user_agent("Yandex-Music-API")
                .connect_timeout(Duration::from_secs(5))
                .read_timeout(Duration::from_secs(12))
                .build()
                .ok()
        })
        .clone()
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hi = (bytes[i + 1] as char).to_digit(16);
            let lo = (bytes[i + 2] as char).to_digit(16);
            if let (Some(hi), Some(lo)) = (hi, lo) {
                out.push((hi * 16 + lo) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn mime_for(url: &str) -> &'static str {
    let clean = url.split('?').next().unwrap_or(url).to_lowercase();
    if clean.contains("flac-mp4") || clean.contains("alac-mp4") {
        return "audio/mp4";
    }
    if clean.ends_with(".mp3") || clean.ends_with("/mp3") {
        "audio/mpeg"
    } else if clean.ends_with(".flac") || clean.ends_with("/flac") {
        "audio/flac"
    } else if clean.ends_with(".m4a") || clean.ends_with(".aac") || clean.ends_with("/aac") {
        "audio/mp4"
    } else if clean.ends_with(".ogg") || clean.ends_with(".opus") {
        "audio/ogg"
    } else {
        "audio/mpeg"
    }
}

fn pick_mime(upstream: &str, target: &str) -> String {
    if upstream.starts_with("audio/") {
        return upstream.to_string();
    }
    mime_for(target).to_string()
}

fn empty(status: u16) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("Access-Control-Allow-Origin", "*")
        .body(Vec::new())
        .expect("empty response")
}

fn unsatisfiable(total: usize) -> Response<Vec<u8>> {
    Response::builder()
        .status(416)
        .header("Access-Control-Allow-Origin", "*")
        .header("Content-Range", format!("bytes */{total}"))
        .body(Vec::new())
        .unwrap_or_else(|_| empty(416))
}

fn parse_range(value: &str, total: usize) -> Option<(usize, Option<usize>)> {
    let raw = value.trim().strip_prefix("bytes=")?;
    let (from, to) = raw.split_once('-')?;
    let from = from.trim();
    let to = to.trim();
    if total == 0 {
        return None;
    }
    if from.is_empty() {
        let suffix: usize = to.parse().ok()?;
        if suffix == 0 {
            return None;
        }
        let start = total.saturating_sub(suffix);
        return Some((start, Some(total - 1)));
    }
    let start: usize = from.parse().ok()?;
    if start >= total {
        return None;
    }
    let end = if to.is_empty() {
        None
    } else {
        let end = to.parse::<usize>().ok()?.min(total - 1);
        if end < start {
            return None;
        }
        Some(end)
    };
    Some((start, end))
}

fn content_range(value: &str) -> Option<(usize, usize, usize)> {
    let (range, total) = value.trim().strip_prefix("bytes ")?.split_once('/')?;
    let (start, end) = range.split_once('-')?;
    let (start, end, total) = (start.parse().ok()?, end.parse().ok()?, total.parse().ok()?);
    (start <= end && end < total).then_some((start, end, total))
}

type StreamSlot = Arc<AsyncMutex<Option<LinearStream>>>;

struct LinearStream {
    response: reqwest::Response,
    mime: String,
    total: usize,
    position: usize,
    last_read: Instant,
    remainder: Vec<u8>,
}

impl LinearStream {
    async fn read_to(&mut self, target: &str, offset: usize, generation: u64) -> Option<Chunk> {
        if offset < self.position || offset >= self.total {
            return None;
        }
        loop {
            let start = self.position;
            let length = BLOCK.min(self.total.checked_sub(start)?);
            let mut body = std::mem::take(&mut self.remainder);
            if body.len() > length {
                self.remainder = body.split_off(length);
            } else {
                body.reserve_exact(length - body.len());
                while body.len() < length {
                    let bytes = self.response.chunk().await.ok()??;
                    let take = bytes.len().min(length - body.len());
                    body.extend_from_slice(&bytes[..take]);
                    self.remainder.extend_from_slice(&bytes[take..]);
                }
            }
            self.position += length;
            let chunk = Chunk {
                url: target.to_owned(),
                start,
                total: self.total,
                mime: self.mime.clone(),
                body: Arc::new(body),
                at: Instant::now(),
            };
            let mut store = cache().lock().ok()?;
            if store.generation != generation {
                return None;
            }
            if offset < self.position || self.position > offset.saturating_sub(WARM_BYTES) {
                store.insert(chunk.clone());
            }
            if offset < self.position {
                return Some(chunk);
            }
        }
    }
}

fn expire_linear(slot: &StreamSlot) {
    let weak = Arc::downgrade(slot);
    let idle = Duration::from_secs(45);
    tokio::spawn(async move {
        let mut wait = idle;
        loop {
            tokio::time::sleep(wait).await;
            let Some(active) = weak.upgrade() else { return };
            let mut guard = active.lock().await;
            let Some(stream) = guard.as_ref() else { return };
            wait = idle.saturating_sub(stream.last_read.elapsed());
            if wait.is_zero() {
                guard.take();
                return;
            }
        }
    });
}

async fn resume_linear(
    slot: &StreamSlot,
    target: &str,
    offset: usize,
    generation: u64,
) -> Option<Chunk> {
    let mut guard = slot.lock().await;
    if let Some(hit) = cache().lock().ok()?.get(target, offset) {
        return Some(hit);
    }
    let mut reader = guard.take()?;
    let result = reader.read_to(target, offset, generation).await?;
    if reader.position < reader.total {
        reader.last_read = Instant::now();
        *guard = Some(reader);
    }
    Some(result)
}

async fn read_block(target: &str, offset: usize, generation: u64) -> Option<Chunk> {
    let (stream, known) = {
        let store = cache().lock().ok()?;
        (
            store
                .streams
                .iter()
                .find(|(url, _)| url == target)
                .map(|(_, slot)| slot.clone()),
            store.total(target),
        )
    };
    if let Some(slot) = stream {
        if let Some(chunk) = resume_linear(&slot, target, offset, generation).await {
            return Some(chunk);
        }
    }
    let end = offset.saturating_add(BLOCK - 1);
    let mut response = http()?
        .get(target)
        .header("Range", format!("bytes={offset}-{end}"))
        .header("Accept-Encoding", "identity")
        .send()
        .await
        .ok()?;
    let upstream = response
        .headers()
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");
    let mime = pick_mime(upstream, target);
    let (total, take) = match response.status().as_u16() {
        206 => {
            let header = response.headers().get("content-range")?.to_str().ok()?;
            let (from, to, size) = content_range(header)?;
            if from != offset {
                return None;
            }
            (Some(size), (to - from + 1).min(BLOCK))
        }
        200 => {
            let size = response
                .content_length()
                .and_then(|n| usize::try_from(n).ok())
                .or(known);
            if let Some(total) = size {
                let reader = LinearStream {
                    response,
                    mime,
                    total,
                    position: 0,
                    last_read: Instant::now(),
                    remainder: Vec::new(),
                };
                let slot = Arc::new(AsyncMutex::new(Some(reader)));
                {
                    let mut store = cache().lock().ok()?;
                    if store.generation != generation {
                        return None;
                    }
                    store.streams.retain(|(url, _)| url != target);
                    if store.streams.len() >= 2 {
                        store.streams.pop_front();
                    }
                    store.streams.push_back((target.to_owned(), slot.clone()));
                }
                if total > BLOCK {
                    expire_linear(&slot);
                }
                return resume_linear(&slot, target, offset, generation).await;
            }
            (None, BLOCK)
        }
        _ => return None,
    };

    let mut body = Vec::with_capacity(take);
    let mut received: usize = 0;
    let mut skip = if total.is_none() { offset } else { 0 };
    while let Some(bytes) = response.chunk().await.ok()? {
        received = received.checked_add(bytes.len())?;
        let discard = skip.min(bytes.len());
        skip -= discard;
        let length = (bytes.len() - discard).min(take - body.len());
        body.extend_from_slice(&bytes[discard..discard + length]);
        if body.len() == take && total.is_some() {
            break;
        }
    }
    let total = total.unwrap_or(received);
    if body.is_empty() || body.len() != take.min(total.checked_sub(offset)?) {
        return None;
    }
    let block = Chunk {
        url: target.to_owned(),
        start: offset,
        total,
        mime,
        body: Arc::new(body),
        at: Instant::now(),
    };
    let mut store = cache().lock().ok()?;
    if store.generation == generation {
        store.insert(block.clone());
    }
    Some(block)
}

async fn ensure_block(target: &str, start: usize) -> Option<Chunk> {
    let aligned = start - start % BLOCK;
    let (generation, gate) = {
        let mut store = cache().lock().ok()?;
        if let Some(hit) = store.get(target, start) {
            return Some(hit);
        }
        (store.generation, store.gate(target, aligned))
    };
    let mut failed = gate.failed.lock().await;
    if *failed {
        return None;
    }
    let offset = {
        let mut store = cache().lock().ok()?;
        if let Some(hit) = store.get(target, start) {
            return Some(hit);
        }
        if start != aligned && store.get(target, aligned).is_some() {
            start
        } else {
            aligned
        }
    };
    let block = tokio::time::timeout(Duration::from_secs(24), async {
        let chunk = read_block(target, offset, generation).await?;
        if start >= chunk.end() && start < chunk.total && start != offset {
            return read_block(target, start, generation).await;
        }
        Some(chunk)
    })
    .await
    .ok()
    .flatten();
    *failed = block.is_none();
    block
}

pub fn set_economy(enabled: bool) {
    if let Ok(mut store) = cache().lock() {
        store.set_economy(enabled);
    }
}

pub fn clear() {
    if let Ok(mut store) = cache().lock() {
        *store = Cache {
            economy: store.economy,
            generation: store.generation.wrapping_add(1),
            ..Cache::default()
        };
    }
}

pub async fn warm(target: String) {
    if !target.starts_with("https://") && !target.starts_with("http://") {
        return;
    }
    let Ok(generation) = cache().lock().map(|store| store.generation) else {
        return;
    };
    let mut start = 0;
    for _ in 0..12 {
        if start >= WARM_BYTES {
            break;
        }
        if !cache()
            .lock()
            .is_ok_and(|store| !store.economy && store.generation == generation)
        {
            break;
        }
        let Some(chunk) = ensure_block(&target, start).await else {
            break;
        };
        if chunk.end() >= chunk.total || chunk.end() <= start {
            break;
        }
        start = chunk.end();
    }
}

fn respond(chunk: &Chunk, start: usize, limit: Option<usize>) -> Response<Vec<u8>> {
    if !chunk.contains(&chunk.url, start) {
        return unsatisfiable(chunk.total);
    }
    let end = limit
        .unwrap_or(chunk.total - 1)
        .min(chunk.end() - 1)
        .min(start.saturating_add(BLOCK - 1));
    if end < start {
        return unsatisfiable(chunk.total);
    }
    let body = chunk.body[start - chunk.start..=end - chunk.start].to_vec();
    Response::builder()
        .status(206)
        .header("Access-Control-Allow-Origin", "*")
        .header(
            "Access-Control-Expose-Headers",
            "Content-Range, Accept-Ranges, Content-Length",
        )
        .header("Accept-Ranges", "bytes")
        .header("Content-Type", &chunk.mime)
        .header("Content-Length", body.len().to_string())
        .header(
            "Content-Range",
            format!("bytes {start}-{end}/{}", chunk.total),
        )
        .body(body)
        .unwrap_or_else(|_| empty(500))
}

fn schedule_next(target: String, start: usize) {
    static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);
    let Ok(slot) = SLOTS.try_acquire() else {
        return;
    };
    let Ok(generation) = cache().lock().map(|store| store.generation) else {
        return;
    };
    tokio::spawn(async move {
        let _slot = slot;
        if cache()
            .lock()
            .is_ok_and(|store| store.generation == generation)
        {
            let _ = ensure_block(&target, start).await;
        }
    });
}

async fn fetch(target: String, range: Option<String>) -> Response<Vec<u8>> {
    if !target.starts_with("https://") && !target.starts_with("http://") {
        return empty(400);
    }
    let known = cache().lock().ok().and_then(|store| store.total(&target));
    let total = match known {
        Some(size) => size,
        None => match ensure_block(&target, 0).await {
            Some(first) => first.total,
            None => return empty(502),
        },
    };
    let (start, limit) = match range.as_deref() {
        Some(value) => match parse_range(value, total) {
            Some(parsed) => parsed,
            None => return unsatisfiable(total),
        },
        None => (0, None),
    };
    let Some(chunk) = ensure_block(&target, start).await else {
        return empty(502);
    };
    if start == chunk.start && chunk.end() < chunk.total && limit.is_none() {
        schedule_next(target, chunk.end());
    }
    respond(&chunk, start, limit)
}

pub fn handle(request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let path = request.uri().path().trim_start_matches('/').to_string();
    let target = percent_decode(&path);
    let range = request
        .headers()
        .get("range")
        .and_then(|value| value.to_str().ok())
        .map(|value| value.to_string());

    tauri::async_runtime::spawn(async move {
        responder.respond(fetch(target, range).await);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
    use tokio::net::TcpListener;

    async fn server(ranges: bool) -> (String, Arc<AtomicUsize>) {
        test_source(ranges, None).await
    }

    async fn test_source(ranges: bool, cap: Option<usize>) -> (String, Arc<AtomicUsize>) {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let url = format!("http://{}/song.flac", listener.local_addr().unwrap());
        let hits = Arc::new(AtomicUsize::new(0));
        let seen = hits.clone();
        tokio::spawn(async move {
            while let Ok((mut socket, _)) = listener.accept().await {
                seen.fetch_add(1, Ordering::SeqCst);
                let mut reader = BufReader::new(&mut socket);
                let size = 3 * BLOCK + 13;
                let (mut start, mut end) = (0, size - 1);
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line).await.unwrap_or(0) == 0 || line == "\r\n" {
                        break;
                    }
                    if let Some(value) = line.to_ascii_lowercase().strip_prefix("range: ") {
                        if ranges {
                            let (from, to) = parse_range(value, size).unwrap();
                            start = from;
                            end = to.unwrap_or(end);
                            if let Some(limit) = cap {
                                end = end.min(start + limit - 1);
                            }
                        }
                    }
                }
                let status = if ranges {
                    format!("206 Partial Content\r\nContent-Range: bytes {start}-{end}/{size}")
                } else {
                    "200 OK".into()
                };
                let response = format!(
                    "HTTP/1.1 {status}\r\nContent-Type: audio/flac\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                    end - start + 1
                );
                let data: Vec<u8> = (start..=end).map(|pos| (pos % 251) as u8).collect();
                if socket.write_all(response.as_bytes()).await.is_ok() {
                    let _ = socket.write_all(&data).await;
                }
            }
        });
        (url, hits)
    }

    #[test]
    fn rejects_malformed_and_backwards_ranges() {
        for range in [
            "bytes=9-8",
            "bytes=-0",
            "bytes=0-no",
            "bytes=0-3,6-8",
            "bytes=10-",
        ] {
            assert_eq!(parse_range(range, 10), None);
        }
        assert_eq!(parse_range("bytes=-3", 10), Some((7, Some(9))));
        assert_eq!(parse_range("bytes=3-888", 10), Some((3, Some(9))));
        assert_eq!(content_range("bytes 0-2/2"), None);
        assert_eq!(content_range("bytes 1-1/2"), Some((1, 1, 2)));
    }

    #[tokio::test]
    async fn parallel_seeks_share_the_request_and_preserve_exact_boundaries() {
        let (url, hits) = server(true).await;
        let mut tasks = Vec::new();
        for index in 0..48 {
            let target = url.clone();
            let start = (index * 137) % 19000;
            tasks.push(tokio::spawn(async move {
                let end = start + 12;
                let response = fetch(target, Some(format!("bytes={start}-{end}"))).await;
                assert_eq!(response.status(), 206);
                assert_eq!(response.headers()["content-type"], "audio/flac");
                assert_eq!(
                    response.headers()["content-range"],
                    format!("bytes {start}-{end}/{}", 3 * BLOCK + 13)
                );
                assert_eq!(
                    response.body(),
                    &(start..=end).map(|x| (x % 251) as u8).collect::<Vec<_>>()
                );
            }));
        }
        for task in tasks {
            task.await.unwrap();
        }
        assert_eq!(hits.load(Ordering::SeqCst), 1);
        let (a, b) = tokio::join!(
            fetch(
                url.clone(),
                Some(format!("bytes={}-{}", BLOCK + 40, BLOCK + 99))
            ),
            fetch(
                url.clone(),
                Some(format!("bytes={}-{}", BLOCK + 20, BLOCK + 28))
            ),
        );
        assert_eq!(a.body().len(), 60);
        assert_eq!(b.body().len(), 9);
        assert_eq!(hits.load(Ordering::SeqCst), 2);
        let tail = fetch(url.clone(), Some("bytes=-7".into())).await;
        assert_eq!(tail.body().len(), 7);
        assert_eq!(tail.body()[0], ((3 * BLOCK + 6) % 251) as u8);
        assert_eq!(fetch(url, Some("bytes=53-42".into())).await.status(), 416);
        assert_eq!(hits.load(Ordering::SeqCst), 3);
    }

    #[tokio::test]
    async fn non_range_servers_do_not_return_the_beginning_for_a_seek() {
        let (url, hits) = server(false).await;
        let offset = 2 * BLOCK + 127;
        let response = fetch(url.clone(), Some(format!("bytes={offset}-"))).await;
        assert_eq!(response.status(), 206);
        assert_eq!(response.body()[0], (offset % 251) as u8);
        assert_eq!(response.body().len(), BLOCK - 127);
        let tail = fetch(
            url.clone(),
            Some(format!("bytes={}-", offset + response.body().len())),
        )
        .await;
        assert_eq!(
            tail.body(),
            &(3 * BLOCK..3 * BLOCK + 13)
                .map(|x| (x % 251) as u8)
                .collect::<Vec<_>>()
        );
        assert_eq!(response.body().len() + tail.body().len(), BLOCK - 114);
        let start = fetch(url, Some("bytes=3-7".into())).await;
        assert_eq!(start.body(), &[3, 4, 5, 6, 7]);
        assert_eq!(hits.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn first_bytes_do_not_wait_for_the_end_of_a_linear_http_stream() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let url = format!("http://{}/linear.flac", listener.local_addr().unwrap());
        let (release, wait) = tokio::sync::oneshot::channel::<()>();
        let task = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut reader = BufReader::new(&mut socket);
            let mut line = String::new();
            while reader.read_line(&mut line).await.unwrap() > 0 && line != "\r\n" {
                line.clear();
            }
            let header = format!(
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                BLOCK * 2 + 5
            );
            socket.write_all(header.as_bytes()).await.unwrap();
            socket.write_all(&vec![7; BLOCK]).await.unwrap();
            wait.await.unwrap();
            socket.write_all(&vec![11; BLOCK + 5]).await.unwrap();
        });
        let first = tokio::time::timeout(
            Duration::from_secs(3),
            fetch(url.clone(), Some("bytes=0-12".into())),
        )
        .await
        .unwrap();
        assert_eq!(first.body(), &[7; 13]);
        release.send(()).unwrap();
        let end = fetch(url.clone(), Some("bytes=-5".into())).await;
        assert_eq!(end.body(), &[11; 5]);
        let middle = fetch(url, Some(format!("bytes={}-{}", BLOCK, BLOCK + 7))).await;
        assert_eq!(middle.body(), &[11; 8]);
        task.await.unwrap();
    }

    #[tokio::test]
    async fn shortened_partial_responses_preserve_offsets_between_seeks() {
        let (url, hits) = test_source(true, Some(BLOCK / 4)).await;
        let start = BLOCK / 2 + 7;
        let response = fetch(url.clone(), Some(format!("bytes={start}-{}", start + 8))).await;
        assert_eq!(response.status(), 206);
        assert_eq!(
            response.body(),
            &(start..=start + 8)
                .map(|x| (x % 251) as u8)
                .collect::<Vec<_>>()
        );
        let second = fetch(url, Some(format!("bytes={}-{}", start + 2, start + 5))).await;
        assert_eq!(second.body(), &response.body()[2..6]);
        assert_eq!(hits.load(Ordering::SeqCst), 2);
    }

    #[tokio::test]
    async fn a_failure_releases_all_waiters_and_a_later_request_can_retry() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let url = format!("http://{}/offline.flac", listener.local_addr().unwrap());
        let replies = tokio::spawn(async move {
            for reply in [
                "503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                "200 OK\r\nContent-Length: 3\r\nConnection: close\r\n\r\nabc",
            ] {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut reader = BufReader::new(&mut socket);
                let mut line = String::new();
                while reader.read_line(&mut line).await.unwrap() > 0 && line != "\r\n" {
                    line.clear();
                }
                socket
                    .write_all(format!("HTTP/1.1 {reply}").as_bytes())
                    .await
                    .unwrap();
            }
        });
        let requests = (0..20).map(|_| fetch(url.clone(), None));
        let responses = futures_util::future::join_all(requests).await;
        assert!(responses.iter().all(|r| r.status() == 502));
        let retry = fetch(url, None).await;
        assert_eq!(retry.body(), b"abc");
        replies.await.unwrap();
    }

    #[test]
    fn economy_trims_immediately_and_preserves_active_reads() {
        let mut store = Cache::default();
        let count = CACHE_BYTES / BLOCK;
        let block = Arc::new(vec![7; BLOCK]);
        for i in 0..count {
            store.insert(Chunk {
                url: "playing".into(),
                start: i * BLOCK,
                total: CACHE_BYTES,
                mime: "audio/mp4".into(),
                body: Arc::clone(&block),
                at: Instant::now(),
            });
        }
        let held = store.get("playing", BLOCK).unwrap();
        let gate = store.gate("playing", BLOCK);
        store.set_economy(true);
        assert_eq!(store.bytes, ECONOMY_CACHE_BYTES);
        assert!(store.get("playing", 0).is_none());
        assert!(store.get("playing", BLOCK).is_some());
        assert!(Arc::ptr_eq(&gate, &store.gate("playing", BLOCK)));
        assert_eq!(held.body[0], 7);
        store.set_economy(false);
        assert_eq!(store.budget(), CACHE_BYTES);
        assert_eq!(store.bytes, ECONOMY_CACHE_BYTES);
    }

    #[test]
    fn cache_is_bounded_and_evicts_least_recently_used_data() {
        let mut store = Cache::default();
        let data = Arc::new(vec![7; BLOCK]);
        let make = |i: usize| Chunk {
            url: format!("track-{i}"),
            start: 0,
            total: BLOCK,
            mime: "audio/mp4".into(),
            body: data.clone(),
            at: Instant::now(),
        };
        let count = CACHE_BYTES / BLOCK;
        for i in 0..count {
            store.insert(make(i));
        }
        assert!(store.get("track-0", 20).is_some());
        store.insert(make(count));
        assert!(store.get("track-1", 0).is_none());
        assert!(store.get("track-0", 0).is_some());
        assert_eq!(store.bytes, CACHE_BYTES);
        store.insert(make(count));
        assert_eq!(store.bytes, CACHE_BYTES);
        assert_eq!(store.chunks.len(), count);
    }
}
