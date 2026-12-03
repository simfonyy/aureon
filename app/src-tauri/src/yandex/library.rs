use std::collections::{HashMap, HashSet};

const LIKED_TRACK_BATCH_SIZE: usize = 100;
use super::*;

impl Yandex {
    pub async fn like(&self, uid: i64, track_id: &str, dislike: bool) -> Result<bool, String> {
        self.set_like(uid, track_id, dislike, false).await
    }

    pub async fn set_like(
        &self,
        uid: i64,
        track_id: &str,
        dislike: bool,
        remove: bool,
    ) -> Result<bool, String> {
        if uid <= 0 {
            return Err("Нет данных аккаунта, войди заново".to_string());
        }
        let bucket = if dislike { "dislikes" } else { "likes" };
        let action = if remove { "remove" } else { "add-multiple" };
        let url = format!("{BASE}/users/{uid}/{bucket}/tracks/{action}");
        let status = self.post_track_ids(&url, track_id).await?;
        if status < 300 {
            return Ok(true);
        }
        if !remove {
            let legacy = format!("{BASE}/users/{uid}/{bucket}/tracks/add");
            let retry = self.post_track_ids(&legacy, track_id).await?;
            if retry < 300 {
                return Ok(true);
            }
        }
        Err(format!("Не удалось обновить оценку: {status}"))
    }

    async fn post_track_ids(&self, url: &str, track_id: &str) -> Result<u16, String> {
        let resp = self
            .http
            .post(url)
            .header("Authorization", self.auth())
            .header("X-Yandex-Music-Client", MUSIC_CLIENT)
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body(format!("track-ids={}", urlencode(track_id)))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        Ok(resp.status().as_u16())
    }

    pub async fn disliked_ids(&self, uid: i64) -> Result<Vec<String>, String> {
        let result = self
            .get_result(&format!("/users/{uid}/dislikes/tracks"))
            .await?;
        Ok(result
            .get("library")
            .and_then(|l| l.get("tracks"))
            .and_then(|t| t.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.get("id").map(val_to_id))
                    .collect()
            })
            .unwrap_or_default())
    }

    pub async fn liked_artists(&self, uid: i64) -> Result<Vec<ArtistDto>, String> {
        let result = self.get_result(&format!("/users/{uid}/likes/artists?with-timestamps=true")).await?;
        let rows = result.as_array().ok_or("Не удалось прочитать любимых артистов")?;
        Ok(rows.iter()
            .filter_map(|row| serde_json::from_value::<YArtist>(row.get("artist").unwrap_or(row).clone()).ok())
            .map(|artist| map_artist(&artist))
            .filter(|artist| !artist.id.is_empty() && !artist.name.is_empty())
            .collect())
    }


    async fn liked_entries(&self, uid: i64) -> Result<Vec<(String, Option<String>)>, String> {
        let result = self.get_result(&format!("/users/{uid}/likes/tracks")).await?;
        liked_entries(&result)
    }

    pub async fn liked_ids(&self, uid: i64) -> Result<Vec<String>, String> {
        Ok(self.liked_entries(uid).await?.into_iter().map(|(id, _)| id).collect())
    }

    pub async fn liked_tracks(&self, uid: i64) -> Result<Vec<TrackDto>, String> {
        let entries = self.liked_entries(uid).await?;
        let mut tracks = Vec::with_capacity(entries.len());
        for group in entries.chunks(LIKED_TRACK_BATCH_SIZE * 3) {
            let batches: Vec<_> = group.chunks(LIKED_TRACK_BATCH_SIZE)
                .map(|batch| self.load_liked_batch(batch))
                .collect();
            for batch in futures_util::future::try_join_all(batches).await? {
                tracks.extend(batch);
            }
        }
        Ok(tracks)
    }

    async fn load_liked_batch(&self, batch: &[(String, Option<String>)]) -> Result<Vec<TrackDto>, String> {
        let ids: Vec<&str> = batch.iter().map(|(id, _)| id.as_str()).collect();
        let mut tracks = self.load_track_metadata(&ids.join(",")).await?;
        let missing: Vec<_> = batch.iter().filter_map(|(id, album)| {
            if tracks.contains_key(id) {
                return None;
            }
            album.as_ref().map(|album| format!("{id}:{album}"))
        }).collect();
        if !missing.is_empty() {
            tracks.extend(self.load_track_metadata(&missing.join(",")).await?);
        }
        Ok(batch.iter().filter_map(|(id, _)| tracks.remove(id)).collect())
    }

    async fn load_track_metadata(&self, ids: &str) -> Result<HashMap<String, TrackDto>, String> {
        let result = self.get_result(&format!("/tracks?track-ids={}", urlencode(ids))).await?;
        let rows = result.as_array().ok_or("Не удалось прочитать понравившиеся треки")?;
        Ok(rows.iter()
            .filter_map(|row| serde_json::from_value::<YTrack>(row.clone()).ok())
            .map(|track| map_track(&track))
            .filter_map(|mut track| {
                let id = track.id.split(':').next()?.to_owned();
                if id.is_empty() { return None; }
                track.id = id.clone();
                Some((id, track))
            })
            .collect())
    }

    pub async fn playlists(&self, uid: i64) -> Result<Vec<PlaylistDto>, String> {
        let result = self
            .get_result(&format!("/users/{uid}/playlists/list"))
            .await?;
        let raw: Vec<YPlaylist> = serde_json::from_value(result).map_err(|e| e.to_string())?;
        Ok(raw
            .into_iter()
            .map(|p| PlaylistDto {
                kind: p.kind,
                title: p.title.unwrap_or_else(|| "Без названия".to_string()),
                track_count: p.track_count.unwrap_or(0),
                cover_url: cover_url(&p.cover.and_then(|c| c.uri).or(p.og_image)),
                owner_uid: p.owner.and_then(|o| o.uid),
            })
            .collect())
    }

    pub async fn playlists_track_ids(
        &self,
        uid: i64,
        kinds: &str,
    ) -> Result<Vec<PlaylistTracksDto>, String> {
        let result = self
            .get_result(&format!("/users/{uid}/playlists?kinds={kinds}"))
            .await?;
        let items = result.as_array().cloned().unwrap_or_default();
        let mut out = Vec::new();
        for item in items {
            let kind = item.get("kind").and_then(|v| v.as_i64()).unwrap_or(0);
            let mut track_ids = Vec::new();
            if let Some(tracks) = item.get("tracks").and_then(|v| v.as_array()) {
                for entry in tracks {
                    let raw = entry
                        .get("id")
                        .or_else(|| entry.get("track").and_then(|t| t.get("id")));
                    let id = match raw {
                        Some(serde_json::Value::String(text)) => Some(text.clone()),
                        Some(serde_json::Value::Number(number)) => Some(number.to_string()),
                        _ => None,
                    };
                    if let Some(id) = id {
                        track_ids.push(id);
                    }
                }
            }
            out.push(PlaylistTracksDto { kind, track_ids });
        }
        Ok(out)
    }

    pub async fn playlist_tracks(&self, uid: i64, kind: i64) -> Result<Vec<TrackDto>, String> {
        let result = self
            .get_result(&format!("/users/{uid}/playlists/{kind}"))
            .await?;
        let full: YPlaylistFull = serde_json::from_value(result).map_err(|e| e.to_string())?;
        Ok(full
            .tracks
            .iter()
            .filter_map(|w| w.track.as_ref())
            .map(map_track)
            .collect())
    }

    async fn revision(&self, uid: i64, kind: i64) -> Result<i64, String> {
        let result = self
            .get_result(&format!("/users/{uid}/playlists/{kind}"))
            .await?;
        result
            .get("revision")
            .and_then(|v| v.as_i64())
            .ok_or_else(|| "Не удалось прочитать версию плейлиста".to_string())
    }

    async fn change_relative(&self, uid: i64, kind: i64, diff: &str) -> Result<bool, String> {
        let mut last_status = 0u16;
        for attempt in 0..4 {
            let revision = self.revision(uid, kind).await?;
            let url = format!("{BASE}/users/{uid}/playlists/{kind}/change-relative");
            let resp = self
                .http
                .post(url)
                .header("Authorization", self.auth())
                .form(&[
                    ("diff", diff.to_string()),
                    ("revision", revision.to_string()),
                ])
                .send()
                .await
                .map_err(|e| e.to_string())?;

            let status = resp.status().as_u16();
            if resp.status().is_success() {
                return Ok(true);
            }
            last_status = status;

            let retryable = status == 412 || status == 409 || status == 429 || status >= 500;
            if !retryable || attempt == 3 {
                break;
            }

        }

        if last_status == 412 {
            return Err(
                "Плейлист изменился на сервере, обнови его и попробуй снова".to_string(),
            );
        }
        Err(format!("Не удалось изменить плейлист: {last_status}"))
    }

    pub async fn playlist_insert(
        &self,
        uid: i64,
        kind: i64,
        at: i64,
        track_id: &str,
        album_id: &str,
    ) -> Result<bool, String> {
        let diff = serde_json::json!([{
            "op": "insert",
            "at": at,
            "tracks": [{ "id": track_id, "albumId": album_id }],
        }]);
        self.change_relative(uid, kind, &diff.to_string()).await
    }

    pub async fn playlist_fill_from_queue(
        &self,
        uid: i64,
        kind: i64,
        tracks: &[PlaylistTrackInput],
    ) -> Result<(), String> {
        let path = format!("/users/{uid}/playlists/{kind}");
        let playlist = self.get_result(&path).await?;
        let count = playlist.get("trackCount").and_then(serde_json::Value::as_u64);
        let entries = playlist.get("tracks").and_then(serde_json::Value::as_array);
        let saved = entries.is_some_and(|entries| {
            entries.len() == tracks.len() && entries.iter().zip(tracks).all(|(entry, track)| {
                entry.get("id").or_else(|| entry.get("track").and_then(|item| item.get("id")))
                    .is_some_and(|id| val_to_id(id).split(':').next() == Some(track.id.as_str()))
            })
        });
        if saved {
            return Ok(());
        }
        if count.is_some_and(|count| count > 0) || entries.is_some_and(|entries| !entries.is_empty()) {
            return Err("Плейлист уже содержит треки. Укажи другое название для очереди.".into());
        }
        let revision = playlist.get("revision")
            .and_then(serde_json::Value::as_i64)
            .ok_or("Не удалось прочитать версию плейлиста")?;
        let diff = serde_json::json!([{ "op": "insert", "at": 0, "tracks": tracks }]);
        self.post_form(
            &format!("{path}/change-relative"),
            &[("revision", revision.to_string()), ("diff", diff.to_string())],
        ).await?;
        Ok(())
    }

    pub async fn playlist_delete(
        &self,
        uid: i64,
        kind: i64,
        from: i64,
        track_id: &str,
        album_id: &str,
    ) -> Result<bool, String> {
        let diff = serde_json::json!([{
            "op": "delete",
            "from": from,
            "to": from + 1,
            "tracks": [{ "id": track_id, "albumId": album_id }],
        }]);
        self.change_relative(uid, kind, &diff.to_string()).await
    }

    pub async fn playlist_recommendations(
        &self,
        uid: i64,
        kind: i64,
    ) -> Result<Vec<TrackDto>, String> {
        let result = self
            .get_result(&format!("/users/{uid}/playlists/{kind}/recommendations"))
            .await?;
        let items = result
            .get("tracks")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        Ok(items
            .into_iter()
            .filter_map(|raw| serde_json::from_value::<YTrack>(raw).ok())
            .map(|track| map_track(&track))
            .collect())
    }

    pub async fn playlist_create(
        &self,
        uid: i64,
        title: &str,
        public: bool,
    ) -> Result<PlaylistDto, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Укажи название плейлиста".to_string());
        }
        let visibility = if public { "public" } else { "private" };
        let result = self
            .post_form(
                &format!("/users/{uid}/playlists/create"),
                &[
                    ("title", title.to_string()),
                    ("visibility", visibility.to_string()),
                ],
            )
            .await?;
        let created: YPlaylist = serde_json::from_value(result).map_err(|e| e.to_string())?;
        Ok(PlaylistDto {
            kind: created.kind,
            title: created.title.unwrap_or_else(|| title.to_string()),
            track_count: created.track_count.unwrap_or(0),
            cover_url: cover_url(&created.cover.and_then(|c| c.uri).or(created.og_image)),
            owner_uid: created.owner.and_then(|o| o.uid),
        })
    }

    pub async fn playlist_rename(&self, uid: i64, kind: i64, title: &str) -> Result<bool, String> {
        let title = title.trim();
        if title.is_empty() {
            return Err("Название не может быть пустым".to_string());
        }
        self.post_form(
            &format!("/users/{uid}/playlists/{kind}/name"),
            &[("value", title.to_string())],
        )
        .await
        .map(|_| true)
    }

    pub async fn playlist_set_visibility(
        &self,
        uid: i64,
        kind: i64,
        public: bool,
    ) -> Result<bool, String> {
        let visibility = if public { "public" } else { "private" };
        self.post_form(
            &format!("/users/{uid}/playlists/{kind}/visibility"),
            &[("value", visibility.to_string())],
        )
        .await
        .map(|_| true)
    }

    pub async fn playlist_remove(&self, uid: i64, kind: i64) -> Result<bool, String> {
        self.post_form(&format!("/users/{uid}/playlists/{kind}/delete"), &[])
            .await
            .map(|_| true)
    }

    pub async fn playlist_clear(&self, uid: i64, kind: i64) -> Result<i64, String> {
        let tracks = self.playlist_tracks(uid, kind).await?;
        let count = tracks.len() as i64;
        if count == 0 {
            return Ok(0);
        }
        let diff = serde_json::json!([{ "op": "delete", "from": 0, "to": count }]);
        self.change_relative(uid, kind, &diff.to_string()).await?;
        Ok(count)
    }

    pub async fn playlist_move(
        &self,
        uid: i64,
        kind: i64,
        from: i64,
        to: i64,
        track_id: &str,
        album_id: &str,
    ) -> Result<bool, String> {
        if from == to {
            return Ok(true);
        }
        self.playlist_delete(uid, kind, from, track_id, album_id)
            .await?;
        let target = if to > from { to } else { to };
        self.playlist_insert(uid, kind, target, track_id, album_id)
            .await
    }
}


fn liked_entries(result: &serde_json::Value) -> Result<Vec<(String, Option<String>)>, String> {
    let rows = result.pointer("/library/tracks")
        .and_then(|tracks| tracks.as_array())
        .ok_or("Не удалось прочитать список лайков Яндекс Музыки")?;
    let mut seen = HashSet::new();
    Ok(rows.iter().filter_map(|row| {
        let id = val_to_id(row.get("id")?);
        let (track, suffix) = id.split_once(':').map_or((id.as_str(), None), |(track, album)| (track, Some(album)));
        if !catalog_id(track) || !seen.insert(track.to_owned()) {
            return None;
        }
        let album = row.get("albumId").map(val_to_id)
            .filter(|id| catalog_id(id))
            .or_else(|| suffix.filter(|id| catalog_id(id)).map(str::to_owned));
        Some((track.to_owned(), album))
    }).collect())
}

fn catalog_id(id: &str) -> bool {
    !id.is_empty() && id.bytes().all(|byte| byte.is_ascii_digit())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn liked_entries_keep_the_full_playlist_order_and_album_ids() {
        let mut rows: Vec<_> = (1..=411).rev().map(|id| json!({"id":id,"albumId":24})).collect();
        rows.push(json!({"id":"12:47"}));
        rows.push(json!({"id":"912:47"}));
        rows.push(json!({"id":null}));
        let entries = liked_entries(&json!({"library":{"tracks":rows}})).unwrap();
        assert_eq!(entries.len(), 412);
        assert_eq!(entries[0], ("411".into(), Some("24".into())));
        assert_eq!(entries[200].0, "211");
        assert_eq!(entries[411], ("912".into(), Some("47".into())));
    }
}
