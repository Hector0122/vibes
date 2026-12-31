// How long you listen to each audiobook and podcast, per day, for Veya and Vital (the Worker
// passes it on). Kept in vibes/listens.json as each day's total, so what you hear offline
// arrives later and sending something twice never counts twice.
import { File, Paths } from 'expo-file-system'
import { MAX_LISTENS_PER_POST, type CloudSong, type Listen } from '../../src/shared/api'
import { bookFraction, chaptersOf } from './books'
import type { Cloud } from './cloud'
import { loadSnapshot } from './offline'
import { isEpisode } from './podcasts'

/** Written to the phone (and sent) this often while something plays; also when it stops. */
const SAVE_EVERY_SEC = 15
const SEND_EVERY_MS = 5 * 60_000
/** Less than this in a day was just a look: it isn't sent. */
const MIN_SEC = 60
/** Close enough to a book's end: the credits. */
const BOOK_TAIL_SEC = 120
/** …and reached by listening, not by dragging the bar there. */
const MIN_STRETCH_SEC = 30
/** Sent days are dropped the next day; unsent ones wait, up to this many. */
const MAX_KEPT = 300

/** `sent`: Veya has it as it is now. */
type Kept = Listen & { sent?: boolean }

/** Nothing left to send of it. */
const done = (l: Kept): boolean => !!l.sent || l.seconds < MIN_SEC

const file = (): File => new File(Paths.document, 'vibes', 'listens.json')
let cloud: Cloud | null = null
let chain: Promise<unknown> = Promise.resolve()
/** Listened to since the last write. */
let pending: { song: CloudSong; chapters: CloudSong[]; seconds: number; time: number; duration: number; at: number; stretch: number } | null = null
let lastSend = 0

/** One change at a time, so a send and a new write don't overwrite each other. */
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = chain.then(job, job)
  chain = run.catch(() => {})
  return run
}

async function read(): Promise<Kept[]> {
  try {
    const f = file()
    const list = f.exists ? (JSON.parse(await f.text()) as Kept[]) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** The day on the phone's clock. */
export function dayOf(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function setListensCloud(c: Cloud | null): void {
  cloud = c
}

/** Every chapter of the book: the list playing may hold only the downloaded ones (offline). */
async function allChapters(book: string, playing: CloudSong[]): Promise<CloudSong[]> {
  const all = chaptersOf((await loadSnapshot())?.songs ?? [], book)
  return all.length >= playing.length ? all : playing
}

// Within what the Worker takes: one it refused would hold back the rest.
const clip = (s: string): string => s.slice(0, 300)

async function toListen(p: NonNullable<typeof pending>): Promise<Listen> {
  const { song, time, duration, at } = p
  const base = { day: dayOf(at), seconds: 0, at }
  if (isEpisode(song)) {
    return {
      ...base,
      kind: 'podcast',
      id: song.podcastId,
      title: clip(song.show?.title ?? song.artists),
      author: clip(song.show?.author ?? ''),
      fraction: duration > 0 ? Math.min(1, time / duration) : 0,
      chapter: clip(song.title),
      finished: false
    }
  }
  const book = song.book!
  const chapters = await allChapters(book, p.chapters)
  const last = chapters.at(-1)?.id === song.id
  const finished = last && duration > 0 && duration - time <= Math.min(BOOK_TAIL_SEC, duration * 0.05) && p.stretch >= MIN_STRETCH_SEC
  return {
    ...base,
    kind: 'book',
    id: book,
    title: book,
    // Uploads from the phone put the book's name here: that's not its author.
    author: song.artists === book ? '' : clip(song.artists),
    fraction: finished ? 1 : bookFraction(chapters, song.id, time, duration),
    chapter: chapters.length > 1 ? clip(song.title) : '',
    finished
  }
}

/**
 * `seconds` more of `song` were heard (called with every update from the player). `stretch`:
 * how long it has been playing without a jump. Songs don't come here: only chapters and episodes.
 */
export function trackListen(
  song: CloudSong,
  chapters: CloudSong[],
  p: { seconds: number; time: number; duration: number; at: number; stretch: number }
): void {
  if (pending && (pending.song.id !== song.id || dayOf(pending.at) !== dayOf(p.at))) void saveListens().catch(() => {})
  pending = { song, chapters, ...p, seconds: (pending?.seconds ?? 0) + p.seconds }
  if (pending.seconds < SAVE_EVERY_SEC) return
  void saveListens().catch(() => {})
  lastSend ||= p.at
  if (p.at - lastSend >= SEND_EVERY_MS) {
    lastSend = p.at
    void flushListens().catch(() => {})
  }
}

/** Adds what's pending to its day's total. */
export function saveListens(): Promise<void> {
  const p = pending
  pending = null
  if (!p) return chain.then(() => {})
  return serial(async () => {
    const now = await toListen(p)
    const list = await read()
    const old = list.find((l) => l.kind === now.kind && l.id === now.id && l.day === now.day)
    const seconds = Math.min(86_400, (old?.seconds ?? 0) + p.seconds)
    // Fractions of a second are kept here, so many short bits still add up.
    const entry: Kept = { ...now, seconds, finished: now.finished || !!old?.finished }
    const kept = list.filter((l) => l !== old && (l.day === now.day || !done(l)))
    await file().write(JSON.stringify([...kept, entry].slice(-MAX_KEPT)))
  })
}

/** Sends the days Veya doesn't have yet; they stay when it can't (offline). */
export function flushListens(): Promise<number> {
  return serial(async () => {
    const c = cloud
    if (!c) return 0
    const list = await read()
    let sent = 0
    for (;;) {
      const batch = list.filter((l) => !done(l)).slice(0, MAX_LISTENS_PER_POST)
      if (!batch.length) return sent
      try {
        await c.sendListens(batch.map(({ sent: _, ...l }) => ({ ...l, seconds: Math.round(l.seconds) })))
      } catch {
        return sent
      }
      for (const l of batch) l.sent = true
      sent += batch.length
      await file().write(JSON.stringify(list))
    }
  })
}

/** It stopped (pause, the end, another title): write it down and send it. */
export function stopListen(): Promise<unknown> {
  lastSend = 0
  return saveListens().then(flushListens)
}

/** Tests: forget what's in memory. */
export function resetListens(): void {
  pending = null
  lastSend = 0
}
