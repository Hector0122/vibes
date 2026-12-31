// Time listened to audiobooks and podcasts, from the player's updates to what Veya gets.
import type { CloudSong, Listen } from '../../../src/shared/api'
import { bookFraction } from '../books'
import { Engine } from '../engine'
import { dayOf, flushListens, resetListens } from '../listens'
import { saveSnapshot } from '../offline'
import { episodeSong } from '../podcasts'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const audio = require('expo-audio') as typeof import('../../__mocks__/expo-audio')
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('expo-file-system') as typeof import('../../__mocks__/expo-file-system')

const FILE = 'file:///docs/vibes/listens.json'
const chapter = (n: number, book = 'Leguas', extra: Partial<CloudSong> = {}): CloudSong => ({
  id: `${n}`.repeat(11), title: `Cap ${n}`, artists: 'Julio Verne', album: book, deezerId: null, deezerArtistId: null, isrc: null,
  durationSec: 1000, coverUrl: null, size: 1, sha256: 'a'.repeat(64), updatedAt: 0, book, chapter: n, ...extra
})
const show = { id: '123456', title: 'Un programa', author: 'Su autor', image: 'https://img.test/c.jpg' }
const episode = (id: string, title: string) =>
  episodeSong({ id, podcastId: show.id, title, url: `https://a.test/${id}.mp3`, durationSec: 1800, publishedAt: 1, image: null, description: '' }, show)

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0))
}
const kept = (): Listen[] => JSON.parse(fs.mockDisk.get(FILE) ?? '[]')

let clock: number
let e: Engine
let sent: Listen[][]
let online: boolean
beforeEach(async () => {
  await settle()
  audio.mockPlaylistReset()
  fs.mockFsReset()
  resetListens()
  for (const n of [1, 2, 3]) fs.mockDisk.set(`file:///docs/vibes/songs/${`${n}`.repeat(11)}.m4a`, 'x')
  clock = new Date(2026, 11, 30, 21, 0, 0).getTime()
  sent = []
  online = true
  e = new Engine(() => clock)
  e.configure({
    sendListens: async (l: Listen[]) => {
      if (!online) throw new Error('offline')
      sent.push(l)
    },
    sendPlays: async () => {}
  } as never)
})

/** Plays on for `sec` seconds, one update a second. */
function listen(sec: number, from: number, duration = 1000): number {
  for (let i = 1; i <= sec; i++) {
    clock += 1000
    audio.mockPlaylistStatus({ currentTime: from + i, duration })
  }
  return from + sec
}

it('counts an audiobook as it plays and sends the day when you pause', async () => {
  const book = [1, 2, 3].map((n) => chapter(n))
  await saveSnapshot({ songs: book, playlists: [], savedAt: 0 })
  await e.playBook(book, book[1].id)
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1000 })
  listen(100, 0)
  e.pause()
  await settle()
  expect(sent).toEqual([
    [{ kind: 'book', id: 'Leguas', title: 'Leguas', author: 'Julio Verne', day: '2026-12-30', seconds: 100, fraction: 1100 / 3000, chapter: 'Cap 2', finished: false, at: clock }]
  ])
  // Later the same day: the day's total, not another bit.
  clock += 3_600_000
  e.toggle()
  await settle()
  audio.mockPlaylistStatus({ currentTime: 100 })
  listen(50, 100)
  e.pause()
  await settle()
  expect(sent.at(-1)).toMatchObject([{ seconds: 150, day: '2026-12-30' }])
})

it('dragging the bar does not count as listening, nor finish the book', async () => {
  const one = [chapter(1, 'Dracula', { artists: 'Dracula', title: 'Dracula' })]
  await e.playBook(one, one[0].id)
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1000 })
  const at = listen(60, 0)
  audio.mockPlaylistStatus({ currentTime: at + 900 }) // jump, almost to the end
  listen(10, at + 900)
  e.pause()
  await settle()
  // One file, no author of its own: neither chapter nor author.
  expect(sent.at(-1)).toMatchObject([{ seconds: 70, finished: false, chapter: '', author: '' }])
})

it('hearing the last stretch finishes the book, and only the last chapter does', async () => {
  const book = [chapter(1), chapter(2)]
  await saveSnapshot({ songs: book, playlists: [], savedAt: 0 })
  await e.playBook(book, book[0].id, 0)
  await settle()
  audio.mockPlaylistStatus({ currentTime: 900, duration: 1000 })
  listen(99, 900)
  audio.mockPlaylistFinish() // on to chapter 2
  await settle()
  expect(sent.flat().some((l) => l.finished)).toBe(false)
  audio.mockPlaylistStatus({ currentTime: 900, duration: 1000 })
  listen(100, 900)
  audio.mockPlaylistFinish()
  await settle()
  expect(sent.at(-1)).toMatchObject([{ finished: true, fraction: 1, seconds: 199, chapter: 'Cap 2' }])
})

it('offline it waits on the phone and arrives later, each day apart; what was sent goes the next day', async () => {
  online = false
  await e.playEpisode(episode('11', 'Episodio 1'))
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1800 })
  listen(60, 0, 1800)
  e.pause()
  await settle()
  clock = new Date(2026, 11, 31, 8, 0, 0).getTime()
  await e.playEpisode(episode('12', 'Episodio 2'))
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1800 })
  listen(90, 0, 1800)
  e.pause()
  await settle()
  expect(sent).toEqual([])
  online = true
  expect(await flushListens()).toBe(2)
  expect(sent[0]).toMatchObject([
    { kind: 'podcast', id: '123456', title: 'Un programa', author: 'Su autor', chapter: 'Episodio 1', day: '2026-12-30', seconds: 60 },
    { chapter: 'Episodio 2', day: '2026-12-31', seconds: 90, fraction: 0.05, finished: false }
  ])
  expect(await flushListens()).toBe(0)
  e.toggle()
  await settle()
  audio.mockPlaylistStatus({ currentTime: 90, duration: 1800 })
  listen(20, 90, 1800)
  e.pause()
  await settle()
  expect(kept().map((l) => [l.day, l.seconds])).toEqual([['2026-12-31', 110]])
})

it('with the screen off (few updates) it counts the same, and it sends along the way', async () => {
  await e.playEpisode(episode('11', 'Episodio 1'))
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1800 })
  for (let i = 1; i <= 3; i++) {
    clock += 400_000
    audio.mockPlaylistStatus({ currentTime: i * 400 })
  }
  await settle()
  expect(sent.at(-1)).toMatchObject([{ seconds: 1200 }]) // still playing
})

it('less than a minute was just a look: it is not sent', async () => {
  await e.playEpisode(episode('11', 'Episodio 1'))
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1800 })
  listen(40, 0, 1800)
  e.pause()
  await settle()
  expect(sent).toEqual([])
  expect(kept()).toMatchObject([{ seconds: 40 }]) // the rest of the day may complete it
})

it('music is never counted here', async () => {
  const s = { ...chapter(1), book: null, chapter: null }
  e.setQueue([s])
  await e.play(s.id)
  audio.mockPlaylistStatus({ currentTime: 0, duration: 1000 })
  listen(60, 0)
  e.pause()
  await settle()
  expect(sent).toEqual([])
  expect(kept()).toEqual([])
})

it('bookFraction: by length, or by chapters when one is unknown', () => {
  const book = [chapter(1, 'x', { durationSec: 300 }), chapter(2, 'x', { durationSec: 100 })]
  expect(bookFraction(book, book[1].id, 50, 100)).toBeCloseTo(350 / 400)
  expect(bookFraction([chapter(1, 'x', { durationSec: null }), book[1]], book[1].id, 50, 100)).toBeCloseTo(0.75)
  expect(bookFraction(book, 'nope', 1, 1)).toBe(0)
  expect(dayOf(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05')
})
