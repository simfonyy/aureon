use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::sync::OnceLock;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::State;

#[cfg(windows)]
use std::fs::File;
#[cfg(windows)]
use std::fs::OpenOptions;
#[cfg(unix)]
use std::os::unix::net::UnixStream;

macro_rules! dev_log {
    ($($arg:tt)*) => {
        #[cfg(debug_assertions)]
        {
            eprintln!("[presence] {}", format!($($arg)*));
        }
    };
}

const OP_HANDSHAKE: u32 = 0;
const OP_FRAME: u32 = 1;
const OP_CLOSE: u32 = 2;
const OP_PING: u32 = 3;
const OP_PONG: u32 = 4;

const RETRY_COOLDOWN: Duration = Duration::from_secs(5);

#[cfg(windows)]
struct Pipe {
    file: File,
}

#[cfg(unix)]
struct Pipe {
    stream: UnixStream,
}

impl Pipe {
    #[cfg(windows)]
    fn open(index: u8) -> Result<Self, String> {
        let path = format!(r"\\.\pipe\discord-ipc-{index}");
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .open(&path)
            .map_err(|e| format!("{path}: {e}"))?;
        Ok(Self { file })
    }

    #[cfg(unix)]
    fn open(index: u8) -> Result<Self, String> {
        let base = std::env::var("XDG_RUNTIME_DIR")
            .or_else(|_| std::env::var("TMPDIR"))
            .or_else(|_| std::env::var("TMP"))
            .or_else(|_| std::env::var("TEMP"))
            .unwrap_or_else(|_| "/tmp".to_string());

        let candidates = [
            format!("{base}/discord-ipc-{index}"),
            format!("{base}/app/com.discordapp.Discord/discord-ipc-{index}"),
            format!("{base}/snap.discord/discord-ipc-{index}"),
            format!("{base}/.flatpak/dev.vencord.Vesktop/xdg-run/discord-ipc-{index}"),
        ];

        let mut last = String::new();
        for path in candidates {
            match UnixStream::connect(&path) {
                Ok(stream) => {
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));
                    return Ok(Self { stream });
                }
                Err(e) => last = format!("{path}: {e}"),
            }
        }
        Err(last)
    }

    #[cfg(windows)]
    fn raw(&mut self) -> &mut File {
        &mut self.file
    }

    #[cfg(unix)]
    fn raw(&mut self) -> &mut UnixStream {
        &mut self.stream
    }

    fn send(&mut self, opcode: u32, payload: &str) -> Result<(), String> {
        let bytes = payload.as_bytes();
        let mut frame = Vec::with_capacity(8 + bytes.len());
        frame.extend_from_slice(&opcode.to_le_bytes());
        frame.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
        frame.extend_from_slice(bytes);

        let io = self.raw();
        io.write_all(&frame).map_err(|e| e.to_string())?;
        io.flush().map_err(|e| e.to_string())
    }

    fn receive(&mut self) -> Result<(u32, String), String> {
        let io = self.raw();

        let mut header = [0u8; 8];
        io.read_exact(&mut header).map_err(|e| e.to_string())?;

        let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
        let length = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;

        if length > 1024 * 256 {
            return Err("Discord прислал слишком большой ответ".to_string());
        }

        let mut body = vec![0u8; length];
        if length > 0 {
            io.read_exact(&mut body).map_err(|e| e.to_string())?;
        }

        Ok((opcode, String::from_utf8_lossy(&body).to_string()))
    }
}

struct Connection {
    application_id: String,
    user: Option<String>,
    pipe: Pipe,
}

#[derive(Default)]
struct DiscordSession {
    connection: Option<Connection>,
    last_attempt: Option<Instant>,
    last_error: Option<String>,
}

type Job = Box<dyn FnOnce(&mut DiscordSession) + Send>;
type Sender = std::sync::mpsc::SyncSender<Job>;

#[derive(Default)]
pub struct DiscordState {
    worker: OnceLock<Result<Sender, String>>,
}

impl DiscordState {
    fn start_worker() -> Result<Sender, String> {
        let (tx, rx) = std::sync::mpsc::sync_channel::<Job>(8);
        std::thread::Builder::new()
            .name("aureon-discord".into())
            .spawn(move || {
                let mut session = DiscordSession::default();
                for job in rx {
                    job(&mut session);
                }
            })
            .map_err(|error| error.to_string())?;
        Ok(tx)
    }

    async fn run<T: Send + 'static>(
        &self,
        job: impl FnOnce(&mut DiscordSession) -> Result<T, String> + Send + 'static,
    ) -> Result<T, String> {
        let sender = self
            .worker
            .get_or_init(Self::start_worker)
            .as_ref()
            .map_err(Clone::clone)?;
        let (done, result) = tokio::sync::oneshot::channel();
        sender
            .try_send(Box::new(move |session| {
                if !done.is_closed() {
                    let _ = done.send(job(session));
                }
            }))
            .map_err(|_| "Discord занят, попробуйте позже".to_string())?;
        tokio::time::timeout(Duration::from_secs(6), result)
            .await
            .map_err(|_| "Discord не ответил вовремя".to_string())?
            .map_err(|_| "Нет соединения с Discord".to_string())?
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresencePayload {
    pub enabled: bool,
    pub application_id: String,
    #[serde(default)]
    pub idle: bool,
    #[serde(default)]
    pub status_display_type: u8,
    pub details: String,
    pub state: String,
    pub album: String,
    pub cover_url: Option<String>,
    pub track_url: String,
    pub details_url: Option<String>,
    pub state_url: Option<String>,
    pub album_url: Option<String>,
    pub button_label: String,
    #[serde(default)]
    pub show_download_button: bool,
    pub started_at: Option<i64>,
    pub ends_at: Option<i64>,
    #[serde(default)]
    pub party_id: Option<String>,
    #[serde(default)]
    pub party_size: Option<u32>,
    #[serde(default)]
    pub party_max: Option<u32>,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PresenceStatus {
    pub connected: bool,
    pub application_id: Option<String>,
    pub user: Option<String>,
    pub last_error: Option<String>,
}

fn nonce() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("aureon-{now}")
}

fn seconds(value: i64) -> i64 {
    if value > 100_000_000_000 {
        value / 1000
    } else {
        value
    }
}

fn clamp(text: &str) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= 128 {
        return trimmed.to_string();
    }
    trimmed.chars().take(128).collect()
}

fn handshake(application_id: &str) -> Result<Connection, String> {
    let mut last = String::new();

    for index in 0u8..10 {
        let mut pipe = match Pipe::open(index) {
            Ok(pipe) => pipe,
            Err(e) => {
                last = e;
                continue;
            }
        };

        dev_log!("pipe {index} opened");

        let hello = serde_json::json!({ "v": 1, "client_id": application_id }).to_string();
        if let Err(e) = pipe.send(OP_HANDSHAKE, &hello) {
            last = e;
            continue;
        }

        let (opcode, body) = match pipe.receive() {
            Ok(frame) => frame,
            Err(e) => {
                last = e;
                continue;
            }
        };

        dev_log!("handshake reply op={opcode} body={body}");

        if opcode == OP_CLOSE {
            let parsed: serde_json::Value = serde_json::from_str(&body).unwrap_or_default();
            let message = parsed
                .get("message")
                .and_then(|v| v.as_str())
                .unwrap_or("Discord закрыл соединение");
            let code = parsed.get("code").and_then(|v| v.as_i64()).unwrap_or(0);

            if code == 4000 || message.to_lowercase().contains("client id") {
                return Err(format!(
                    "Discord отверг Application ID {application_id}: {message}. Создай приложение на discord.com/developers/applications и вставь его ID."
                ));
            }
            return Err(format!("Discord закрыл соединение: {message} (код {code})"));
        }

        if opcode != OP_FRAME {
            last = format!("неожиданный опкод {opcode}");
            continue;
        }

        let parsed: serde_json::Value = serde_json::from_str(&body).unwrap_or_default();
        let event = parsed.get("evt").and_then(|v| v.as_str()).unwrap_or("");

        if event != "READY" {
            last = format!("Discord ответил событием {event}");
            continue;
        }

        let user = parsed
            .get("data")
            .and_then(|d| d.get("user"))
            .and_then(|u| u.get("username"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        dev_log!("READY as {user:?}");

        return Ok(Connection {
            application_id: application_id.to_string(),
            user,
            pipe,
        });
    }

    if last.is_empty() {
        Err("Discord не найден. Запусти Discord и попробуй снова.".to_string())
    } else {
        Err(format!(
            "Discord не найден (проверено 10 каналов). Последняя ошибка: {last}"
        ))
    }
}

const AUREON_LOGO: &str =
    "https://cdn.discordapp.com/app-assets/1575203322128891924/1575245830129188964.png";
const AUREON_HOME: &str = "https://github.com/simfonyy/aureon";

fn activity_json(payload: &PresencePayload, level: u8) -> serde_json::Value {
    let mut map = serde_json::Map::new();
    if level <= 3 {
        map.insert(
            "type".to_string(),
            (if payload.idle { 0 } else { 2 }).into(),
        );
        if !payload.idle && matches!(payload.status_display_type, 1 | 2) {
            map.insert(
                "status_display_type".to_string(),
                payload.status_display_type.into(),
            );
        }
    }
    for (key, value) in [("details", &payload.details), ("state", &payload.state)] {
        if !value.trim().is_empty() {
            map.insert(key.to_string(), clamp(value).into());
        }
    }

    if level == 0 && !payload.idle {
        for (key, link) in [
            ("details_url", &payload.details_url),
            ("state_url", &payload.state_url),
        ] {
            if let Some(url) = link
                .as_deref()
                .filter(|u| u.starts_with("https://music.yandex.ru/"))
            {
                map.insert(key.into(), url.into());
            }
        }
    }

    if let (Some(start), true) = (payload.started_at, !payload.idle && level <= 2) {
        let mut timestamps = serde_json::Map::new();
        timestamps.insert("start".to_string(), seconds(start).into());
        if let Some(end) = payload.ends_at {
            timestamps.insert("end".to_string(), seconds(end).into());
        }
        map.insert(
            "timestamps".to_string(),
            serde_json::Value::Object(timestamps),
        );
    }

    if level <= 1 {
        let mut assets = serde_json::Map::new();
        if payload.idle && payload.application_id == "1575203322128891924" {
            assets.insert("large_image".into(), AUREON_LOGO.into());
            assets.insert("large_text".into(), "Aureon".into());
            if level == 0 {
                assets.insert("large_url".into(), AUREON_HOME.into());
            }
        } else if !payload.idle {
            if let Some(cover) = payload
                .cover_url
                .as_deref()
                .filter(|url| url.starts_with("https://"))
            {
                assets.insert("large_image".into(), cover.into());
                if level == 0
                    && payload
                        .track_url
                        .starts_with("https://music.yandex.ru/track/")
                {
                    assets.insert("large_url".into(), payload.track_url.clone().into());
                } else if !payload.album.trim().is_empty() {
                    assets.insert("large_text".into(), clamp(&payload.album).into());
                }
            }
            assets.insert("small_image".into(), AUREON_LOGO.into());
            assets.insert("small_text".into(), "Aureon".into());
            if level == 0 {
                assets.insert("small_url".into(), AUREON_HOME.into());
            }
        }
        if !assets.is_empty() {
            map.insert("assets".into(), assets.into());
        }
    }

    if level == 0 {
        if let Some(size) = payload.party_size.filter(|n| *n > 0) {
            let max = payload.party_max.unwrap_or(size).max(size);
            let id = payload
                .party_id
                .clone()
                .unwrap_or_else(|| "aureon-together".to_string());
            map.insert(
                "party".to_string(),
                serde_json::json!({ "id": id, "size": [size, max] }),
            );
        }
    }

    if level <= 2 {
        let mut buttons = Vec::with_capacity(2);
        let label = payload.button_label.trim();
        if !label.is_empty() && payload.track_url.starts_with("https://") {
            let short: String = label.chars().take(31).collect();
            buttons.push(serde_json::json!({ "label": short, "url": payload.track_url }));
        }
        if payload.show_download_button {
            buttons.push(serde_json::json!({
                "label": "Скачать Aureon",
                "url": "https://github.com/simfonyy/aureon/releases/latest",
            }));
        }
        if buttons.len() < 2 && !payload.idle {
            if let Some(url) = payload
                .album_url
                .as_deref()
                .filter(|u| u.starts_with("https://music.yandex.ru/album/"))
            {
                buttons.push(serde_json::json!({ "label": "Открыть альбом", "url": url }));
            }
        }
        if !buttons.is_empty() {
            map.insert("buttons".to_string(), serde_json::Value::Array(buttons));
        }
    }

    serde_json::Value::Object(map)
}

fn send_activity(
    connection: &mut Connection,
    activity: Option<serde_json::Value>,
) -> Result<(), String> {
    let args = match activity {
        Some(value) => serde_json::json!({ "pid": std::process::id(), "activity": value }),
        None => {
            serde_json::json!({ "pid": std::process::id(), "activity": serde_json::Value::Null })
        }
    };

    let frame = serde_json::json!({
        "cmd": "SET_ACTIVITY",
        "nonce": nonce(),
        "args": args,
    })
    .to_string();

    dev_log!("-> {frame}");
    connection.pipe.send(OP_FRAME, &frame)?;

    loop {
        let (opcode, body) = connection.pipe.receive()?;
        dev_log!("<- op={opcode} {body}");

        match opcode {
            OP_PING => {
                connection.pipe.send(OP_PONG, &body)?;
                continue;
            }
            OP_PONG => continue,
            OP_CLOSE => {
                let parsed: serde_json::Value = serde_json::from_str(&body).unwrap_or_default();
                let message = parsed
                    .get("message")
                    .and_then(|v| v.as_str())
                    .unwrap_or("соединение закрыто");
                return Err(format!("Discord закрыл соединение: {message}"));
            }
            _ => {}
        }

        let parsed: serde_json::Value = serde_json::from_str(&body).unwrap_or_default();

        if parsed.get("evt").and_then(|v| v.as_str()) == Some("ERROR") {
            let message = parsed
                .get("data")
                .and_then(|d| d.get("message"))
                .and_then(|v| v.as_str())
                .unwrap_or("Discord отклонил активность");
            return Err(message.to_string());
        }

        if parsed.get("cmd").and_then(|v| v.as_str()) == Some("SET_ACTIVITY") {
            return Ok(());
        }

        return Ok(());
    }
}

fn push(connection: &mut Connection, payload: &PresencePayload) -> Result<(), String> {
    let mut last = String::new();

    for level in 0u8..5 {
        match send_activity(connection, Some(activity_json(payload, level))) {
            Ok(()) => {
                dev_log!("activity accepted at level {level}");
                return Ok(());
            }
            Err(e) => {
                dev_log!("activity rejected at level {level}: {e}");
                last = e;
            }
        }
    }

    Err(last)
}

impl DiscordSession {
    fn status(&self) -> PresenceStatus {
        PresenceStatus {
            connected: self.connection.is_some(),
            application_id: self.connection.as_ref().map(|c| c.application_id.clone()),
            user: self.connection.as_ref().and_then(|c| c.user.clone()),
            last_error: self.last_error.clone(),
        }
    }

    fn connect(&mut self, id: &str) -> Result<(), String> {
        self.connection = None;
        self.last_attempt = Some(Instant::now());
        self.connection = Some(handshake(id)?);
        Ok(())
    }

    fn update(&mut self, payload: &PresencePayload) -> Result<(), String> {
        let id = payload.application_id.trim();
        if !payload.enabled || id.is_empty() {
            if let Some(mut connection) = self.connection.take() {
                let _ = send_activity(&mut connection, None);
            }
            self.last_attempt = None;
            return Ok(());
        }

        if self
            .connection
            .as_ref()
            .is_some_and(|c| c.application_id != id)
        {
            self.last_attempt = None;
            self.connection = None;
        }
        if self.connection.is_none() {
            if self
                .last_attempt
                .is_some_and(|at| at.elapsed() < RETRY_COOLDOWN)
            {
                return self.last_error.clone().map_or(Ok(()), Err);
            }
            self.connect(id)?;
        }
        let mut connection = self.connection.take().ok_or("Нет соединения с Discord")?;
        if let Err(_error) = push(&mut connection, payload) {
            dev_log!("retrying with a fresh connection after: {_error}");
            drop(connection);
            connection = handshake(id)?;
            push(&mut connection, payload)?;
        }
        self.connection = Some(connection);
        Ok(())
    }
}

#[tauri::command]
pub async fn update_discord_presence(
    payload: PresencePayload,
    state: State<'_, DiscordState>,
) -> Result<(), String> {
    state
        .run(move |session| {
            let result = session.update(&payload);
            session.last_error = result.as_ref().err().cloned();
            result
        })
        .await
}

#[tauri::command]
pub async fn clear_discord_presence(state: State<'_, DiscordState>) -> Result<(), String> {
    state
        .run(|session| {
            if let Some(connection) = session.connection.as_mut() {
                let _ = send_activity(connection, None);
            }
            Ok(())
        })
        .await
}

#[tauri::command]
pub async fn discord_presence_status(
    state: State<'_, DiscordState>,
) -> Result<PresenceStatus, String> {
    state.run(|session| Ok(session.status())).await
}

#[tauri::command]
pub async fn reconnect_discord_presence(
    application_id: String,
    state: State<'_, DiscordState>,
) -> Result<PresenceStatus, String> {
    let id = application_id.trim();
    if id.is_empty() || !id.chars().all(|ch| ch.is_ascii_digit()) {
        return Err("Не задан Application ID".to_string());
    }
    state
        .run(move |session| {
            let result = session.connect(application_id.trim());
            session.last_error = result.as_ref().err().cloned();
            result.map(|_| session.status())
        })
        .await
}

#[tauri::command]
pub async fn validate_discord_app(application_id: String) -> Result<String, String> {
    let id = application_id.trim().to_string();
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) {
        return Err("Application ID должен состоять только из цифр".to_string());
    }

    let url = format!(
        "{}://discord.com/api/v10/oauth2/applications/{id}/rpc",
        "https"
    );

    let res = reqwest::Client::new()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Не удалось проверить ID: {e}"))?;

    if res.status().as_u16() == 404 {
        return Err(
            "Приложения с таким Application ID не существует. Создай своё на discord.com/developers/applications и вставь его ID."
                .to_string(),
        );
    }

    if !res.status().is_success() {
        return Err(format!("Discord ответил {}", res.status().as_u16()));
    }

    let body: serde_json::Value = res.json().await.map_err(|e| e.to_string())?;
    Ok(body
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Discord app")
        .to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn ipc_runs_on_one_background_thread_in_command_order() {
        let runtime = std::thread::current().id();
        let state = DiscordState::default();
        let worker = state
            .run(|session| {
                session.last_error = Some("checking".into());
                Ok(std::thread::current().id())
            })
            .await
            .unwrap();
        assert_ne!(worker, runtime);
        let status = state
            .run(move |session| {
                assert_eq!(std::thread::current().id(), worker);
                Ok(session.status())
            })
            .await
            .unwrap();
        assert_eq!(status.last_error.as_deref(), Some("checking"));
        assert!(!status.connected);
    }

    #[test]
    fn track_cover_and_album_links_have_distinct_destinations() {
        let track = "https://music.yandex.ru/track/9001";
        let artist = "https://music.yandex.ru/artist/1";
        let album = "https://music.yandex.ru/album/321";
        let mut payload: PresencePayload = serde_json::from_value(serde_json::json!({
            "enabled": true, "applicationId": "1575203322128891924",
            "details": "Marquee", "state": "Aureon Lab", "album": "Marquee Sessions",
            "coverUrl": "https://covers.example/9001", "trackUrl": track,
            "detailsUrl": track, "stateUrl": artist, "albumUrl": album,
            "buttonLabel": "Открыть трек", "showDownloadButton": true
        }))
        .unwrap();

        let activity = activity_json(&payload, 0);
        assert_eq!(activity["details_url"], track);
        assert_eq!(activity["state_url"], artist);
        assert_eq!(activity["assets"]["large_url"], track);
        assert!(activity["assets"].get("large_text").is_none());
        assert_eq!(activity["assets"]["small_url"], AUREON_HOME);
        assert_eq!(activity["buttons"][1]["label"], "Скачать Aureon");

        payload.show_download_button = false;
        assert_eq!(activity_json(&payload, 0)["buttons"][1]["url"], album);
    }
}
