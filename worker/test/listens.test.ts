// Audiobooks and podcasts listened to on the phone, handed to Veya's Worker.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Avance } from '../src/env'
import type { Listen } from '../../src/shared/api'
import { createHarness, type Harness } from './fakes'

const listen = (extra: Partial<Listen> = {}): Listen => ({
  kind: 'book', id: 'Frankenstein', title: 'Frankenstein', author: 'Mary Shelley',
  day: '2026-12-30', seconds: 600, fraction: 0.25, chapter: '', finished: false, at: 1_798_700_000_000, ...extra
})

let h: Harness
let got: Avance[]
beforeEach(() => {
  h = createHarness()
  got = []
  h.env.VEYA = { dejar: async (app, list) => void (expect(app).toBe('vibes'), got.push(...list)) }
})

describe('POST /v1/listens', () => {
  it('passes each title and day to Veya, always under the same id', async () => {
    const show = listen({ kind: 'podcast', id: '123456', title: 'Un programa', author: 'Su autor', chapter: 'Episodio 2' })
    expect((await h.call('POST', '/v1/listens', { listens: [listen(), show] })).status).toBe(200)
    await h.call('POST', '/v1/listens', { listens: [listen({ seconds: 900 })] })
    expect(got).toHaveLength(3)
    expect(got[0]).toEqual({
      tipo: 'book', ref: expect.stringMatching(/^libro-[0-9a-f]{32}$/), titulo: 'Frankenstein', autor: 'Mary Shelley',
      fecha: '2026-12-30', segundos: 600, fraccion: 0.25, capitulo: '', terminado: false, leido: 1_798_700_000_000
    })
    expect(got[1]).toMatchObject({ tipo: 'podcast', ref: 'podcast-123456', capitulo: 'Episodio 2' })
    expect(got[2]).toMatchObject({ ref: got[0].ref, segundos: 900 })
  })

  it('answers 502 when Veya is down or not connected, so the phone keeps it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    h.env.VEYA = { dejar: async () => Promise.reject(new Error('down')) }
    expect((await h.call('POST', '/v1/listens', { listens: [listen()] })).status).toBe(502)
    h.env.VEYA = undefined
    expect((await h.call('POST', '/v1/listens', { listens: [listen()] })).status).toBe(502)
  })

  it('needs the token and refuses odd data', async () => {
    expect((await h.call('POST', '/v1/listens', { listens: [listen()] }, null)).status).toBe(401)
    for (const bad of [{ seconds: -1 }, { fraction: 2 }, { day: 'hoy' }, { title: ' ' }, { kind: 'song' }, { kind: 'podcast', id: 'x' }, { at: 0 }]) {
      expect((await h.call('POST', '/v1/listens', { listens: [{ ...listen(), ...bad }] })).status).toBe(400)
    }
    expect((await h.call('POST', '/v1/listens', { listens: [] })).status).toBe(400)
    expect(got).toEqual([])
  })
})
