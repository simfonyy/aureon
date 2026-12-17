export interface PlayEvent {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  cover: string | null;
  at: number;
  seconds: number;
}

export interface RankRow {
  key: string;
  label: string;
  sub: string;
  cover: string | null;
  plays: number;
  seconds: number;
}

export function listeningTime(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (seconds > 0 && !minutes) return "< 1 мин";
  if (minutes < 60) return minutes + " мин";
  return Math.floor(minutes / 60) + " ч" + (minutes % 60 ? " " + minutes % 60 + " мин" : "");
}

export const MIN_PLAY_SECONDS = 20;

export function isPlayEvent(value: unknown): value is PlayEvent {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<PlayEvent>;
  return typeof row.id === 'string' && row.id.length > 0 && typeof row.title === 'string'
    && typeof row.artist === 'string' && (row.artistId == null || typeof row.artistId === 'string')
    && (row.cover == null || typeof row.cover === 'string')
    && typeof row.at === 'number' && Number.isFinite(new Date(row.at).getTime())
    && typeof row.seconds === 'number' && Number.isFinite(row.seconds) && row.seconds >= 0;
}

function dayKey(d: Date) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function addPlay(rows: Map<string, RankRow>, key: string, label: string, sub: string, event: PlayEvent) {
  let row = rows.get(key);
  if (!row) {
    row = { key, label, sub, cover: null, plays: 0, seconds: 0 };
    rows.set(key, row);
  }
  if (!row.cover && event.cover) row.cover = event.cover;
  if (event.seconds >= MIN_PLAY_SECONDS) row.plays++;
  row.seconds += event.seconds;
}

export function listeningReport(events: readonly PlayEvent[], span: number, selected = '', now = Date.now()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - span + 1);
  const cursor = new Date(start);
  const daily = Array.from({ length: span }, () => {
    const day = dayKey(cursor);
    const label = cursor.getDate() + '.' + String(cursor.getMonth() + 1).padStart(2, '0');
    cursor.setDate(cursor.getDate() + 1);
    return { day, label, seconds: 0 };
  });
  const calendar = new Map(daily.map(row => [row.day, row]));
  const tracks = new Map<string, RankRow>();
  const artists = new Map<string, RankRow>();
  const counted = new Set<string>();
  const history: PlayEvent[] = [];
  const first = start.getTime();
  let plays = 0, seconds = 0;
  for (const event of events) {
    if (!event || !Number.isFinite(event.at) || event.at < first || event.at > now || !Number.isFinite(event.seconds) || event.seconds <= 0) continue;
    const row = calendar.get(dayKey(new Date(event.at)));
    if (!row) continue;
    row.seconds += event.seconds;
    seconds += event.seconds;
    if (event.seconds >= MIN_PLAY_SECONDS) {
      plays++;
      counted.add(event.id);
    }
    if (selected && !row.day.startsWith(selected)) continue;
    history.push(event);
    addPlay(tracks, event.id, event.title, event.artist, event);
    const artist = event.artist || "Без исполнителя";
    addPlay(artists, event.artistId || artist, artist, '', event);
  }
  const ranked = (rows: Map<string, RankRow>) => [...rows.values()].sort((a, b) => b.seconds - a.seconds);
  return {
    daily, seconds, plays, unique: counted.size,
    activeDays: daily.filter(row => row.seconds > 0).length,
    tracks: ranked(tracks), artists: ranked(artists),
    history: history.sort((a, b) => b.at - a.at),
  };
}
