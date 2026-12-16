// Downloads to the phone: a big file (a whole audiobook) comes in pieces and survives a cut connection.
import type { CloudSong } from '../../../src/shared/api'
import { deleteSong, downloadSong, localUri, PIECE_BYTES } from '../offline'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('expo-file-system') as typeof import('../../__mocks__/expo-file-system')

beforeEach(() => fs.mockFsReset())

const song = (size: number): CloudSong =>
  ({ id: 'bookbookboo', title: 'Guerra Mundial Z', size, sha256: 'x' }) as unknown as CloudSong
const expected = (size: number): string => Array.from({ length: size }, (_, i) => String(i % 10)).join('')
const noWait = async (): Promise<void> => {}
const PART = 'file:///docs/vibes/songs/bookbookboo.part'
const DONE = 'file:///docs/vibes/songs/bookbookboo.m4a'

// Pieces are 8 MB; a test file of 2.5 pieces is enough.
const SIZE = PIECE_BYTES * 2 + PIECE_BYTES / 2

it('a small file comes in one go, as before', async () => {
  fs.mockDownloads.size = () => 5
  await downloadSong(async () => 'https://r2.test/GET/small', song(5), undefined, noWait)
  expect(fs.mockDownloads.ranges).toEqual([''])
  expect(fs.mockDisk.get(DONE)).toBe('xxxxx')
})

it('a big file comes piece by piece, whole and in order, with its progress', async () => {
  fs.mockDownloads.size = () => SIZE
  const seen: number[] = []
  await downloadSong(async () => 'https://r2.test/GET/big', song(SIZE), (f) => seen.push(f), noWait)
  expect(fs.mockDownloads.ranges).toEqual([
    `bytes=0-${PIECE_BYTES - 1}`,
    `bytes=${PIECE_BYTES}-${2 * PIECE_BYTES - 1}`,
    `bytes=${2 * PIECE_BYTES}-${SIZE - 1}`
  ])
  expect(fs.mockDisk.get(DONE) === expected(SIZE)).toBe(true)
  expect(fs.mockDisk.has(PART)).toBe(false)
  expect(seen).toEqual([0, 0.4, 0.8, 1])
  expect(localUri('bookbookboo')).toBe(DONE)
})

it('when the connection drops it tries that piece again with a fresh URL, and goes on', async () => {
  fs.mockDownloads.size = () => SIZE
  let n = 0
  fs.mockDownloads.hook = async (_url, range) => {
    if (range?.startsWith(`bytes=${PIECE_BYTES}-`) && n++ < 2) throw new Error('Software caused connection abort')
  }
  let urls = 0
  await downloadSong(async () => `https://r2.test/GET/big?${++urls}`, song(SIZE), undefined, noWait)
  expect(fs.mockDisk.get(DONE) === expected(SIZE)).toBe(true)
  expect(fs.mockDownloads.ranges.filter((r) => r.startsWith(`bytes=${PIECE_BYTES}-`))).toHaveLength(3)
  expect(urls).toBe(3) // a new URL after each failure
})

it('if it keeps failing, the .part stays and the next download picks up where it stopped', async () => {
  fs.mockDownloads.size = () => SIZE
  fs.mockDownloads.hook = async (_url, range) => {
    if (range?.startsWith(`bytes=${2 * PIECE_BYTES}-`)) throw new Error('Software caused connection abort')
  }
  await expect(downloadSong(async () => 'u', song(SIZE), undefined, noWait)).rejects.toThrow(
    'Se cortó la descarga de "Guerra Mundial Z". Vuelve a descargarla para seguir donde se quedó.'
  )
  expect(fs.mockDisk.get(PART)?.length).toBe(2 * PIECE_BYTES)
  expect(fs.mockDisk.has(DONE)).toBe(false)

  fs.mockDownloads.hook = async () => {}
  fs.mockDownloads.ranges = []
  await downloadSong(async () => 'u', song(SIZE), undefined, noWait)
  expect(fs.mockDownloads.ranges).toEqual([`bytes=${2 * PIECE_BYTES}-${SIZE - 1}`])
  expect(fs.mockDisk.get(DONE) === expected(SIZE)).toBe(true)
})

it('removing the song also removes a download left halfway', () => {
  fs.mockDisk.set(PART, 'half')
  deleteSong('bookbookboo')
  expect(fs.mockDisk.has(PART)).toBe(false)
})
