import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, safeStorage, shell, Tray } from 'electron'
import { mkdirSync } from 'fs'
import { join } from 'path'
import { YOUTUBE_ID_RE } from '../shared/api'
import type { CloudSettingsInput, LocalSong, Recommendations, SearchResult, SongRef, TaskProgress } from '../shared/types'
import { CloudClient } from './cloud/client'
import { pullPlaylistOps } from './cloud/playlist-ops'
import { createPlaylistSync } from './cloud/playlist-sync'
import { toCloudRecommendations } from './cloud/recommendations'
import { importPhonePlays } from './cloud/plays'
import { addRequested, processRequests } from './cloud/requests'
import { sendToVelody } from './cloud/velody'
import { checkForUpdate, installMode, installUpdate, type DesktopUpdate, type UpdateProgress } from './updater'
import { execFile } from 'child_process'
import { tmpdir } from 'os'
import { CloudSettingsStore } from './cloud/settings'
import { startAudioServer } from './audio-server'
import { Library } from './library'
import { defaultTools } from './media'
import { averageColor, vivid } from './color'
import { cachedLyrics, fetchLyrics } from './lyrics'
import { lookupDeezer } from './metadata'
import { Playlists } from './playlists'
import {
  addFromSearch,
  applyCloudDeletions,
  deleteSongs,
  detectLanguages,
  downloadMissing,
  enrichYoutubeSongs,
  importEsound,
  recordPlay,
  uploadAll,
  type TaskContext
} from './tasks'
import { findOnYoutube, radioFor, recommend, searchYoutube, streamResolver } from './youtube'
import { keepLang } from '../shared/lang'
import { autostartFirstRun, HIDDEN_FLAG, isAutostartOn, PLAY_FLAG, secondLaunch, setAutostart } from './autostart'
import { trayMenu, trayTooltip, type PlayerCommand, type PlayerState } from './tray'
import trayIconPath from '../../build/icon.png?asset'

// Tests point these at fixtures; normal runs use the real locations.
if (process.env.VIBES_USER_DATA) app.setPath('userData', process.env.VIBES_USER_DATA)
const esoundDir = (): string =>
  process.env.VIBES_ESOUND_DIR || join(app.getPath('appData'), 'eSound Music')

let win: BrowserWindow | null = null
let tray: Tray | null = null
/** Closing the window only hides it (music keeps going); "Salir" in the tray really quits. */
let quitting = false

/** How often to look for songs marked on the phone while the app is open. */
const REQUESTS_EVERY_MS = 2 * 60_000
/** And how often to refresh the phone's "Recomendado para ti" (also whenever Home loads them). */
const RECOMMEND_EVERY_MS = 6 * 60 * 60_000

function send(channel: string, payload: LocalSong | TaskProgress | UpdateProgress | string[] | null): void {
  win?.webContents.send(channel, payload)
}

/** One job at a time per kind: a second click while it runs gets the running one. */
function single<T>(fn: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null
  return () => (running ??= fn().finally(() => (running = null)))
}

async function main(): Promise<void> {
  // One Vibes: opening it again (or the autostart one) shows the window that's there,
  // or with --play, plays / pauses it where it is.
  if (!app.requestSingleInstanceLock()) return app.quit()
  app.on('second-instance', (_e, argv) =>
    secondLaunch(argv) === 'toggle' ? win?.webContents.send('player-command', 'toggle' satisfies PlayerCommand) : showWindow()
  )
  app.on('before-quit', () => (quitting = true))
  await app.whenReady()
  const userData = app.getPath('userData')
  const audioDir = join(userData, 'audio')
  mkdirSync(audioDir, { recursive: true })

  const library = new Library(join(userData, 'library.json'))
  await library.load()
  const playlists = new Playlists(join(userData, 'playlists.json'))
  await playlists.load()
  const settings = new CloudSettingsStore(join(userData, 'cloud.json'), safeStorage)
  const { port } = await startAudioServer(audioDir)
  // Playlists are mirrored to the cloud (for the phone) after every change.
  /** The phone's playlist edits, into the desktop's playlists (the window is told). */
  const pullPhoneEdits = async (client: CloudClient): Promise<number> => {
    const n = await pullPlaylistOps(client, (ops) => playlists.applyOps(ops))
    if (n) win?.webContents.send('playlists-changed', null)
    return n
  }
  const playlistSync = createPlaylistSync({
    list: () => playlists.list(),
    pull: pullPhoneEdits,
    client: async () => {
      const active = await settings.active()
      return active ? new CloudClient({ baseUrl: active.url, token: active.token, retries: 1 }) : null
    },
    onError: (err) => console.warn('No se pudieron subir las playlists:', (err as Error).message)
  })
  /** Runs a playlist change, then queues the cloud copy. */
  const changed = async <T>(job: Promise<T>): Promise<T> => {
    const out = await job
    playlistSync.schedule()
    return out
  }
  const ctx: TaskContext = {
    library,
    audioDir,
    tools: defaultTools(),
    onSong: (s) => send('song-updated', s),
    onProgress: (p) => send('progress', p),
    enrich: (title, artists, durationSec) => lookupDeezer(title, artists, durationSec)
  }

  ipcMain.handle('songs:list', () => library.list())
  // Library songs play from disk; anything else (a preview, the radio) streams from YouTube.
  const stream = streamResolver(ctx.tools)
  ipcMain.handle('songs:audio-url', async (_e, id: string) => {
    const file = library.get(id)?.file
    if (file) return `http://127.0.0.1:${port}/${file}`
    return YOUTUBE_ID_RE.test(String(id)) ? stream(String(id)).catch(() => '') : ''
  })
  ipcMain.handle('youtube:radio', async (_e, id: string) => {
    const tracks = await radioFor(ctx.tools, String(id), library.list())
    // Radio from a Spanish song stays in Spanish (same for English).
    const want = library.get(String(id))?.lang
    return want ? keepLang(tracks, library.list(), want) : tracks
  })
  ipcMain.handle('esound:import', single(() => importEsound(ctx, esoundDir())))
  ipcMain.handle('songs:download-missing', single(() => downloadMissing(ctx)))
  ipcMain.handle(
    'cloud:upload',
    single(async () => {
      const active = await settings.active()
      if (!active) throw new Error('Configura la nube primero (URL y token)')
      return uploadAll(ctx, new CloudClient({ baseUrl: active.url, token: active.token }))
    })
  )
  // Accent color of a cover ("r g b"), for tinting the UI; cached per URL.
  const colors = new Map<string, Promise<string | null>>()
  ipcMain.handle('cover:color', (_e, url: string) => {
    // https only (127.0.0.1 too, for the E2E's fake cover server).
    if (typeof url !== 'string' || !/^(https:\/\/|http:\/\/127\.0\.0\.1:)/.test(url)) return null
    let c = colors.get(url)
    if (!c) {
      c = (async () => {
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
          if (!res.ok) return null
          const img = nativeImage.createFromBuffer(Buffer.from(await res.arrayBuffer()))
          if (img.isEmpty()) return null
          return vivid(averageColor(img.resize({ width: 24, height: 24 }).toBitmap())).join(' ')
        } catch {
          colors.delete(url) // offline: try again next time
          return null
        }
      })()
      colors.set(url, c)
    }
    return c
  })
  ipcMain.handle('lyrics:get', (_e, song: SongRef) =>
    cachedLyrics(join(userData, 'lyrics'), song, (s) => fetchLyrics(s))
  )
  ipcMain.handle('songs:played', (_e, id: string) => recordPlay(ctx, String(id)))
  // Suggestions for the phone too: the ones shown here, uploaded to the cloud.
  const shareRecommendations = async (rec: Recommendations): Promise<void> => {
    const active = await settings.active()
    if (!active || rec.results.length === 0) return
    await new CloudClient({ baseUrl: active.url, token: active.token, retries: 1 })
      .putRecommendations(toCloudRecommendations(rec))
      .catch((err) => console.warn('No se pudieron subir las recomendaciones:', (err as Error).message))
  }
  const refreshPhoneRecommendations = single(async () => {
    if (!(await settings.active())) return
    await shareRecommendations(await recommend(ctx.tools, library.list()))
  })
  ipcMain.handle('youtube:recommend', async () => {
    const rec = await recommend(ctx.tools, library.list())
    void shareRecommendations(rec)
    return rec
  })
  ipcMain.handle('youtube:search', (_e, query: string) => searchYoutube(ctx.tools, String(query ?? '')))
  // A second click on the same song while it is being added gets the same job.
  const adding = new Map<string, Promise<LocalSong>>()
  const add = (result: SearchResult): Promise<LocalSong> => {
    const id = String(result?.id)
    let job = adding.get(id)
    if (!job) {
      job = (async () => {
        const active = await settings.active()
        const client = active ? new CloudClient({ baseUrl: active.url, token: active.token }) : null
        return addFromSearch(ctx, result, client)
      })().finally(() => adding.delete(id))
      adding.set(id, job)
    }
    return job
  }
  ipcMain.handle('songs:add', (_e, result: SearchResult) => add(result))
  /** After songs are deleted: out of the playlists (and the cloud's copy), and the window is told. */
  const forget = async (ids: string[]): Promise<string[]> => {
    if (!ids.length) return ids
    for (const p of playlists.list()) {
      for (const id of ids) if (p.songIds.includes(id)) await playlists.removeSong(p.id, id)
    }
    playlistSync.schedule()
    send('playlists-changed', null)
    send('songs-removed', ids)
    return ids
  }
  ipcMain.handle('songs:delete', async (_e, ids: unknown) => {
    const list = (Array.isArray(ids) ? ids : []).map(String).filter((id) => library.get(id))
    const active = await settings.active()
    const client = active ? new CloudClient({ baseUrl: active.url, token: active.token }) : null
    return forget(await deleteSongs(ctx, list, client))
  })

  // "Hay una versión nueva": GitHub's latest release; the .deb build installs it in place.
  const mode = installMode({ isPackaged: app.isPackaged, execPath: process.execPath, appImage: process.env.APPIMAGE })
  let offer: DesktopUpdate | null = null
  ipcMain.handle('update:check', async () => {
    if (mode === 'none') return null
    offer = await checkForUpdate(app.getVersion())
    return offer && { version: offer.version, mode }
  })
  ipcMain.handle('update:install', async () => {
    if (!offer) throw new Error('No hay actualización pendiente')
    if (mode === 'appimage') return void (await shell.openExternal(offer.pageUrl))
    const run = (file: string, args: string[]): Promise<{ code: number | null; output: string }> =>
      new Promise((resolve) =>
        execFile(file, args, { timeout: 10 * 60_000, maxBuffer: 4 << 20 }, (err, stdout, stderr) =>
          resolve({ code: err ? ((err as { code?: number }).code ?? 1) : 0, output: `${stdout}\n${stderr}` })
        )
      )
    await installUpdate(offer, { tmpDir: tmpdir(), fetch, run }, (p) => send('update-progress', p))
    // The new files are in /opt/Vibes now: start them.
    // (Without --play: updating shouldn't start the music.)
    app.relaunch({ args: process.argv.slice(1).filter((a) => a !== PLAY_FLAG) })
    app.exit(0)
  })

  // Vibes → Velody: the song waits in the cloud until Velody downloads and separates it.
  ipcMain.handle('velody:send', async (_e, ids: unknown) => {
    const active = await settings.active()
    if (!active) throw new Error('Activa la nube para mandar canciones a Velody')
    const client = new CloudClient({ baseUrl: active.url, token: active.token })
    const list = (Array.isArray(ids) ? ids : []).map(String).flatMap((id) => library.get(id) ?? [])
    return sendToVelody(client, list)
  })
  ipcMain.handle('velody:list', async () => {
    const active = await settings.active()
    if (!active) return []
    try {
      const client = new CloudClient({ baseUrl: active.url, token: active.token, retries: 0 })
      return (await client.listVelodySends()).sends.map((s) => s.id)
    } catch {
      return [] // offline or an older Worker: nothing shown as sent
    }
  })

  // Songs marked on the phone (downloaded here while the app is open), and its plays.
  const lyricsText = (s: SongRef): Promise<string | null> =>
    cachedLyrics(join(userData, 'lyrics'), s, (x) => fetchLyrics(x)).then((l) => l?.plain ?? null)
  const checkRequests = single(async () => {
    const active = await settings.active()
    const client = active ? new CloudClient({ baseUrl: active.url, token: active.token, retries: 1 }) : null
    if (client) {
      const run = await processRequests(client, (r) => addRequested(r, add, (want) => findOnYoutube(ctx.tools, want)))
      if (run.done || run.failed) console.log(`Canciones del celular: ${run.done} agregadas, ${run.failed} con error`)
      // Playlist edits from the phone: in, then our set goes back up.
      if (await pullPhoneEdits(client)) playlistSync.schedule()
      // And what was listened to on the phone counts here too (for the recommendations).
      const plays = await importPhonePlays(client, (id, at) => recordPlay(ctx, id, at))
      if (plays) console.log(`Reproducciones del celular: ${plays}`)
      // Songs deleted on the phone go here too.
      await forget(await applyCloudDeletions(ctx, client))
    }
    // The language of new songs (or the one given by putting it in "Inglés" / "Español"), up to the phone too.
    const langs = await detectLanguages(ctx, lyricsText, client, playlists.handPicked(library.list()))
    if (langs) console.log(`Idioma actualizado en la nube: ${langs} canciones`)
    // The "Inglés" / "Español" playlists follow the languages, here and on the phone.
    if (await playlists.syncByLang(library.list())) {
      playlistSync.schedule()
      send('playlists-changed', null)
    }
  })
  const checkRequestsQuietly = (): void => void checkRequests().catch(() => {}) // offline: next time
  setInterval(checkRequestsQuietly, REQUESTS_EVERY_MS)
  setInterval(() => void refreshPhoneRecommendations().catch(() => {}), RECOMMEND_EVERY_MS)

  ipcMain.handle('playlists:list', () => playlists.list())
  ipcMain.handle('playlists:create', (_e, name: string) => changed(playlists.create(name)))
  ipcMain.handle('playlists:rename', (_e, id: string, name: string) => changed(playlists.rename(id, name)))
  ipcMain.handle('playlists:delete', (_e, id: string) => changed(playlists.remove(id)))
  ipcMain.handle('playlists:add', (_e, id: string, songIds: string[]) =>
    // Only songs that are in the library.
    changed(playlists.add(id, (Array.isArray(songIds) ? songIds : []).filter((s) => library.get(String(s)))))
  )
  ipcMain.handle('playlists:remove-song', (_e, id: string, songId: string) =>
    changed(playlists.removeSong(id, songId))
  )
  ipcMain.handle('playlists:move', (_e, id: string, from: number, to: number) =>
    changed(playlists.move(id, Number(from), Number(to)))
  )
  ipcMain.handle('cloud:get-settings', () => settings.view())
  ipcMain.handle('cloud:save-settings', async (_e, input: CloudSettingsInput) => {
    const view = await settings.save(input)
    playlistSync.schedule() // a newly set-up cloud gets the playlists right away
    checkRequestsQuietly()
    return view
  })
  ipcMain.handle('cloud:test', async (_e, input: CloudSettingsInput) => {
    try {
      const r = await settings.resolve({ url: input.url, token: input.token })
      if (!r) return { ok: false, error: 'Falta la URL o el token' }
      await new CloudClient({ baseUrl: r.url, token: r.token, retries: 0 }).health()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: (err as Error).message }
    }
  })

  win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 720,
    minHeight: 480,
    // --background de tokens.css en cada modo, para que no parpadee al abrir.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0A0B0D' : '#FFFFFF',
    title: 'Vibes',
    autoHideMenuBar: true,
    // Started at login: only the icon in the bar until it's opened.
    show: !process.argv.includes(HIDDEN_FLAG),
    // Hidden, it still has to move on to the next song on time.
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false, backgroundThrottling: false }
  })
  win.on('close', (e) => {
    if (quitting || !tray) return
    e.preventDefault()
    win?.hide()
  })
  setUpTray(mode === 'deb' ? process.execPath : mode === 'appimage' ? (process.env.APPIMAGE ?? null) : null, userData)
  // Links (e.g. to YouTube) open in the browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  // Started with --play: the page starts the music itself, once it has the songs.
  const hash = process.argv.includes(PLAY_FLAG) ? 'play' : ''
  if (process.env.ELECTRON_RENDERER_URL) await win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else await win.loadFile(join(__dirname, '../renderer/index.html'), { hash })

  // In the background: real covers for songs added from YouTube earlier.
  enrichYoutubeSongs(ctx).catch(() => {})
  // And the cloud gets the current playlists (in case they changed while offline).
  playlistSync.schedule()
  // And songs marked on the phone while this computer was off.
  checkRequestsQuietly()
}

function showWindow(): void {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

/**
 * The icon in the bar: ▶/⏸, ⏭, ⏮ go to the player in the window (shown or not).
 * `exec` is the installed app to start at login (null when running from source: no autostart).
 */
function setUpTray(exec: string | null, userData: string): void {
  const configHome = process.env.XDG_CONFIG_HOME || join(app.getPath('home'), '.config')
  if (exec) autostartFirstRun(configHome, exec, join(userData, 'autostart-offered'))
  let state: PlayerState = { playing: false, title: null }
  tray = new Tray(nativeImage.createFromPath(trayIconPath).resize({ width: 24, height: 24 }))
  const render = (): void => {
    tray?.setToolTip(trayTooltip(state))
    tray?.setContextMenu(
      Menu.buildFromTemplate(
        trayMenu(state, {
          command: (c: PlayerCommand) => win?.webContents.send('player-command', c),
          show: showWindow,
          quit: () => app.quit(),
          autostart: exec
            ? {
                on: isAutostartOn(configHome),
                set: (on) => {
                  setAutostart(configHome, exec, on)
                  render()
                }
              }
            : null
        })
      )
    )
  }
  tray.on('click', showWindow)
  ipcMain.on('player:state', (_e, s: PlayerState) => {
    state = { playing: !!s?.playing, title: typeof s?.title === 'string' ? s.title : null }
    render()
  })
  render()
}

app.on('window-all-closed', () => app.quit())
main().catch((err) => {
  console.error(err)
  app.exit(1)
})
