import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import type { Podcast, PodcastEpisode } from '../../../src/shared/api'
import type { Cloud } from '../cloud'
import { onWifi } from '../network'
import {
  deleteEpisode,
  downloadEpisode,
  loadEpisodePositions,
  loadSavedEpisodes,
  type EpisodePositions,
  type SavedEpisode
} from '../offline'
import {
  episodeProgress,
  episodeSong,
  episodeSongId,
  length,
  published,
  startAt,
  type EpisodeSong
} from '../podcasts'
import { colors, fonts, iconSize } from '../theme'

interface Props {
  /** null without internet: only the downloaded episodes. */
  cloud: Cloud | null
  /** The song or episode playing (to mark it), and whether it plays (positions move). */
  currentId: string | null
  playing: boolean
  onPlay: (episode: EpisodeSong, from: number) => void
}

type Show = Podcast & { subscribed: boolean }

/** Podcasts: your shows, a search (Apple's directory) and a show's episodes. */
export function PodcastsScreen({ cloud, currentId, playing, onPlay }: Props): React.JSX.Element {
  const [subs, setSubs] = useState<Podcast[] | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Show[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [show, setShow] = useState<Podcast | null>(null)
  /** Agregar podcast: the search, from the ➕. */
  const [adding, setAdding] = useState(false)
  const dl = useEpisodeDownloads()
  const [showDownloads, setShowDownloads] = useState(false)

  const loadSubs = useCallback(async (): Promise<void> => {
    setError(null)
    if (!cloud) return setSubs([])
    try {
      setSubs(await cloud.listPodcastSubscriptions())
    } catch (e) {
      setError((e as Error).message)
      setSubs((s) => s ?? [])
    }
  }, [cloud])

  useEffect(() => {
    void loadSubs()
  }, [loadSubs])

  async function search(): Promise<void> {
    if (!query.trim() || !cloud) return
    setBusy(true)
    setError(null)
    try {
      setResults(await cloud.searchPodcasts(query))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const subscribed = (id: string): boolean => !!subs?.some((p) => p.id === id)

  async function toggleSub(p: Podcast): Promise<void> {
    setError(null)
    if (!cloud) return
    try {
      setSubs(
        subscribed(p.id) ? await cloud.unsubscribePodcast(p.id) : await cloud.subscribePodcast(p)
      )
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Without internet only what's on the phone can play.
  if (!cloud || showDownloads) {
    return (
      <DownloadsScreen
        dl={dl}
        offline={!cloud}
        onClose={() => setShowDownloads(false)}
        currentId={currentId}
        playing={playing}
        onPlay={onPlay}
      />
    )
  }

  if (show) {
    return (
      <ShowScreen
        dl={dl}
        cloud={cloud}
        show={show}
        subscribed={subscribed(show.id)}
        onToggleSub={() => void toggleSub(show)}
        onClose={() => setShow(null)}
        currentId={currentId}
        playing={playing}
        onPlay={onPlay}
      />
    )
  }

  if (adding) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <Pressable
              onPress={() => {
                setAdding(false)
                setQuery('')
                setResults(null)
              }}
              accessibilityLabel="Volver"
              hitSlop={12}
            >
              <MaterialCommunityIcons name="chevron-left" size={iconSize.lg} color={colors.text} />
            </Pressable>
            <Text style={styles.addTitle}>Agregar podcast</Text>
          </View>
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={iconSize.sm} color={colors.faint} />
            <TextInput
              testID="podcast-search"
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => void search()}
              returnKeyType="search"
              placeholder="Nombre del podcast o tema"
              placeholderTextColor={colors.faint}
              autoCorrect={false}
              autoFocus
            />
            {busy && <ActivityIndicator size="small" color={colors.pink} />}
          </View>
          <Text style={styles.hint}>
            Cualquier podcast del directorio de Apple Podcasts. Suscríbete para tenerlo en Podcasts.
          </Text>
          {error && (
            <Text testID="podcast-error" style={styles.error}>
              {error}
            </Text>
          )}
        </View>
        <FlatList
          data={results ?? []}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            busy || results === null ? undefined : (
              <Text style={styles.empty}>No encontré nada con eso.</Text>
            )
          }
          renderItem={({ item: p }) => (
            <ShowRow
              show={p}
              onOpen={() => setShow(p)}
              trailing={
                <Pressable
                  accessibilityLabel={
                    subscribed(p.id)
                      ? `Quitar suscripción a ${p.title}`
                      : `Suscribirse a ${p.title}`
                  }
                  hitSlop={10}
                  onPress={() => void toggleSub(p)}
                >
                  <MaterialCommunityIcons
                    name={subscribed(p.id) ? 'check-circle' : 'plus-circle-outline'}
                    size={iconSize.lg}
                    color={colors.pink}
                  />
                </Pressable>
              }
            />
          )}
        />
      </View>
    )
  }

  const n = subs?.length ?? 0
  return (
    <FlatList
      style={styles.root}
      data={subs ?? []}
      keyExtractor={(p) => p.id}
      refreshControl={
        <RefreshControl
          refreshing={false}
          onRefresh={() => void loadSubs()}
          tintColor={colors.pink}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Podcasts</Text>
              <Text style={styles.count}>
                {n === 1 ? '1 podcast suscrito' : `${n} podcasts suscritos`}
              </Text>
            </View>
            <Pressable
              onPress={() => setAdding(true)}
              accessibilityLabel="Agregar podcast"
              hitSlop={8}
              style={styles.iconBtn}
            >
              <MaterialCommunityIcons name="plus" size={iconSize.lg} color={colors.text} />
            </Pressable>
          </View>
          {error && (
            <Text testID="podcast-error" style={styles.error}>
              {error}
            </Text>
          )}
          {dl.saved.length > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowDownloads(true)}
              style={({ pressed }) => [styles.downloadsRow, pressed && { opacity: 0.6 }]}
            >
              <MaterialCommunityIcons name="download" size={iconSize.md} color={colors.pink} />
              <Text style={styles.rowTitle}>
                Descargados · {dl.saved.length === 1 ? '1 episodio' : `${dl.saved.length} episodios`}
              </Text>
            </Pressable>
          )}
        </View>
      }
      ListEmptyComponent={
        subs === null ? (
          <ActivityIndicator style={{ padding: 32 }} color={colors.pink} />
        ) : (
          <Text style={styles.empty}>
            Todavía no sigues ningún podcast. Toca + para buscar uno y suscribirte.
          </Text>
        )
      }
      renderItem={({ item: p }) => (
        <ShowRow
          show={p}
          onOpen={() => setShow(p)}
          trailing={<MaterialCommunityIcons name="chevron-right" size={iconSize.sm} color={colors.faint} />}
        />
      )}
    />
  )
}

function ShowRow(props: {
  show: Podcast
  onOpen: () => void
  trailing: React.ReactNode
}): React.JSX.Element {
  const p = props.show
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Podcast: ${p.title}`}
      onPress={props.onOpen}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Cover uri={p.image} />
      <View style={styles.text}>
        <Text numberOfLines={2} style={styles.rowTitle}>
          {p.title}
        </Text>
        {!!p.author && (
          <Text numberOfLines={1} style={styles.sub}>
            {p.author}
          </Text>
        )}
      </View>
      {props.trailing}
    </Pressable>
  )
}

function Cover({ uri, size = 52 }: { uri: string | null; size?: number }): React.JSX.Element {
  return uri ? (
    <Image source={{ uri }} style={[styles.cover, { width: size, height: size }]} />
  ) : (
    <View style={[styles.cover, styles.coverEmpty, { width: size, height: size }]}>
      <MaterialCommunityIcons name="microphone" size={size / 2.2} color={colors.faint} />
    </View>
  )
}

/** A show: subscribe, and its episodes (newest first), each where it was left. */
function ShowScreen(props: {
  dl: EpisodeDownloads
  cloud: Cloud
  show: Podcast
  subscribed: boolean
  onToggleSub: () => void
  onClose: () => void
  currentId: string | null
  playing: boolean
  onPlay: (episode: EpisodeSong, from: number) => void
}): React.JSX.Element {
  const { cloud, show, currentId, playing } = props
  const [episodes, setEpisodes] = useState<PodcastEpisode[] | null>(null)
  const [positions, setPositions] = useState<EpisodePositions>({})
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (): Promise<void> => {
    setError(null)
    try {
      setEpisodes(await cloud.podcastEpisodes(show.id))
    } catch (e) {
      setError((e as Error).message)
      setEpisodes((x) => x ?? [])
    }
  }, [cloud, show.id])

  useEffect(() => {
    void load()
  }, [load])

  // Fresh positions whenever something starts, stops or changes.
  useEffect(() => {
    void loadEpisodePositions().then(setPositions, () => {})
  }, [currentId, playing])

  return (
    <View style={styles.root}>
      <FlatList
        data={episodes ?? []}
        keyExtractor={(e) => e.id}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => void load()}
            tintColor={colors.pink}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Pressable onPress={props.onClose} accessibilityLabel="Volver" hitSlop={12}>
              <MaterialCommunityIcons name="chevron-left" size={iconSize.lg} color={colors.text} />
            </Pressable>
            <View style={styles.showTop}>
              <Cover uri={show.image} size={96} />
              <View style={styles.text}>
                <Text numberOfLines={3} style={styles.showTitle}>
                  {show.title}
                </Text>
                {!!show.author && (
                  <Text numberOfLines={1} style={styles.sub}>
                    {show.author}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={props.onToggleSub}
                  style={[styles.subBtn, props.subscribed && styles.subBtnOn]}
                >
                  <Text style={styles.subBtnText}>
                    {props.subscribed ? 'Suscrito' : 'Suscribirse'}
                  </Text>
                </Pressable>
              </View>
            </View>
            {(error ?? props.dl.error) && <Text style={styles.error}>{error ?? props.dl.error}</Text>}
          </View>
        }
        ListEmptyComponent={
          episodes === null ? (
            <ActivityIndicator style={{ padding: 32 }} color={colors.pink} />
          ) : error ? undefined : (
            <Text style={styles.empty}>Este podcast no tiene episodios para escuchar.</Text>
          )
        }
        renderItem={({ item: ep }) => (
          <EpisodeRow
            ep={ep}
            show={show}
            positions={positions}
            currentId={currentId}
            playing={playing}
            onPlay={props.onPlay}
            dl={props.dl}
          />
        )}
      />
    </View>
  )
}

type EpisodeDownloads = ReturnType<typeof useEpisodeDownloads>

/** Episodes on the phone: the list, the ones downloading, and download / remove (asking first). */
function useEpisodeDownloads() {
  const [saved, setSaved] = useState<SavedEpisode[]>([])
  const [busy, setBusy] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => void loadSavedEpisodes().then(setSaved, () => {}), [])
  useEffect(reload, [reload])

  const run = async (ep: PodcastEpisode, show: Podcast): Promise<void> => {
    setError(null)
    setBusy((b) => [...b, ep.id])
    try {
      await downloadEpisode(ep, show, Date.now())
    } catch (e) {
      setError(`No se pudo descargar «${ep.title}»: ${(e as Error).message}`)
    } finally {
      setBusy((b) => b.filter((x) => x !== ep.id))
      reload()
    }
  }

  return {
    saved,
    error,
    isSaved: (id: string): boolean => saved.some((x) => x.episode.id === id),
    isBusy: (id: string): boolean => busy.includes(id),
    /** An hour of podcast is ~50 MB: on mobile data, ask first. */
    download: async (ep: PodcastEpisode, show: Podcast): Promise<void> => {
      if (await onWifi()) return run(ep, show)
      Alert.alert('Estás usando datos móviles', '¿Descargar el episodio de todos modos? Puede gastar tu plan de datos.', [
        { text: 'Esperar a Wi-Fi', style: 'cancel' },
        { text: 'Descargar', onPress: () => void run(ep, show) }
      ])
    },
    remove: (ep: PodcastEpisode): void =>
      Alert.alert('Quitar del teléfono', `«${ep.title}» se podrá seguir escuchando con internet.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Quitar', style: 'destructive', onPress: () => void deleteEpisode(ep.id).then(reload) }
      ])
  }
}

/** One episode: play it (where it was left), its notes, and ⬇ / ✓ to keep it on the phone. */
function EpisodeRow(props: {
  ep: PodcastEpisode
  show: Podcast
  positions: EpisodePositions
  currentId: string | null
  playing: boolean
  onPlay: (episode: EpisodeSong, from: number) => void
  dl: EpisodeDownloads
  /** In Descargados: the show's name under the title. */
  withShow?: boolean
}): React.JSX.Element {
  const { ep, show, positions, currentId, playing, dl } = props
  const [open, setOpen] = useState(false)
  const on = currentId === episodeSongId(ep.id)
  const prog = episodeProgress(ep, positions)
  const info = [
    props.withShow ? show.title : '',
    published(ep.publishedAt),
    prog && 'heard' in prog
      ? 'Escuchado'
      : prog && prog.left > 0
        ? `Quedan ${length(prog.left) || '1 min'}`
        : length(ep.durationSec)
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <View style={styles.episode}>
      <View style={styles.episodeMain}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Episodio: ${ep.title}`}
          onPress={() => props.onPlay(episodeSong(ep, show), startAt(ep, positions))}
          onLongPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.episodeMain, { flex: 1 }, pressed && { opacity: 0.6 }]}
        >
          <View style={styles.text}>
            <Text
              numberOfLines={2}
              style={[
                styles.rowTitle,
                on && { color: colors.pink },
                prog && 'heard' in prog && { color: colors.muted }
              ]}
            >
              {ep.title}
            </Text>
            <Text style={styles.sub}>{info}</Text>
          </View>
          <MaterialCommunityIcons
            name={on && playing ? 'volume-high' : 'play-circle'}
            size={iconSize.lg}
            color={on ? colors.pink : colors.text}
          />
        </Pressable>
        {dl.isBusy(ep.id) ? (
          <ActivityIndicator testID={`episode-downloading-${ep.id}`} size="small" color={colors.pink} />
        ) : dl.isSaved(ep.id) ? (
          <Pressable accessibilityLabel={`Quitar del teléfono: ${ep.title}`} onPress={() => dl.remove(ep)} hitSlop={8}>
            <MaterialCommunityIcons name="check-circle" size={iconSize.md} color={colors.pink} />
          </Pressable>
        ) : (
          <Pressable accessibilityLabel={`Descargar: ${ep.title}`} onPress={() => void dl.download(ep, show)} hitSlop={8}>
            <MaterialCommunityIcons name="arrow-down-circle-outline" size={iconSize.md} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {!!ep.description && (
        <Pressable onPress={() => setOpen(!open)} hitSlop={6}>
          <Text numberOfLines={open ? undefined : 2} style={styles.notes}>
            {ep.description}
          </Text>
        </Pressable>
      )}
    </View>
  )
}

/** The episodes on the phone, from every show: what plays without internet. */
function DownloadsScreen(props: {
  dl: EpisodeDownloads
  offline: boolean
  onClose: () => void
  currentId: string | null
  playing: boolean
  onPlay: (episode: EpisodeSong, from: number) => void
}): React.JSX.Element {
  const { dl, currentId, playing } = props
  const [positions, setPositions] = useState<EpisodePositions>({})
  useEffect(() => {
    void loadEpisodePositions().then(setPositions, () => {})
  }, [currentId, playing])
  return (
    <FlatList
      style={styles.root}
      data={dl.saved}
      keyExtractor={(x) => x.episode.id}
      ListHeaderComponent={
        <View style={styles.header}>
          {!props.offline && (
            <Pressable onPress={props.onClose} accessibilityLabel="Volver" hitSlop={12}>
              <MaterialCommunityIcons name="chevron-left" size={iconSize.lg} color={colors.text} />
            </Pressable>
          )}
          <Text style={styles.title}>Descargados</Text>
          <Text style={styles.count}>
            {props.offline ? 'Sin conexión: solo suenan los episodios en tu teléfono.' : 'Episodios en tu teléfono'}
          </Text>
          {dl.error && <Text style={styles.error}>{dl.error}</Text>}
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          No tienes episodios descargados. Con internet, toca ⬇ en un episodio para guardarlo en el teléfono.
        </Text>
      }
      renderItem={({ item }) => (
        <EpisodeRow
          ep={item.episode}
          show={item.show}
          positions={positions}
          currentId={currentId}
          playing={playing}
          onPlay={props.onPlay}
          dl={dl}
          withShow
        />
      )}
    />
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  // Same top as Música and Libros.
  header: { paddingHorizontal: 20, paddingTop: 56, paddingBottom: 8 },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHi
  },
  title: { color: colors.text, fontSize: 30, fontFamily: fonts.display },
  count: { color: colors.muted, fontSize: 13, marginTop: 4 },
  addTitle: { color: colors.text, fontSize: 26, fontWeight: '800' },
  hint: { color: colors.faint, fontSize: 12, marginTop: 10, lineHeight: 17 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14
  },
  input: { flex: 1, color: colors.text, paddingVertical: 10, fontSize: 15 },
  section: {
    color: colors.muted,
    fontSize: 13,
    fontFamily: fonts.mono,
    marginTop: 16,
    textTransform: 'uppercase'
  },
  error: { color: colors.red, marginTop: 10, fontSize: 14 },
  empty: { color: colors.faint, textAlign: 'center', padding: 32, fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 8
  },
  cover: { borderRadius: 10, backgroundColor: colors.skeleton },
  coverEmpty: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '500' },
  sub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  showTop: { flexDirection: 'row', gap: 14, marginTop: 12, alignItems: 'center' },
  showTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  subBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.pink
  },
  subBtnOn: { backgroundColor: colors.surfaceHi },
  subBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  episode: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomColor: colors.border,
    borderBottomWidth: 1
  },
  episodeMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  downloadsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  notes: { color: colors.faint, fontSize: 13, marginTop: 6, lineHeight: 18 }
})
