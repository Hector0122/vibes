import { MaterialCommunityIcons } from '@expo/vector-icons'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { colors, iconSize } from '../theme'
import type { Player } from '../usePlayer'
import { SleepTimer } from './SleepTimer'

/** The bar at the bottom: what's playing, progress, and the controls. */
export function PlayerBar({
  player,
  onOpen
}: {
  player: Player
  onOpen?: () => void
}): React.JSX.Element | null {
  const s = player.current
  if (!s) return null
  const pct = player.duration > 0 ? Math.min(1, player.time / player.duration) : 0

  return (
    <View style={styles.bar}>
      <View style={styles.track}>
        <View testID="progress" style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      <View style={styles.row}>
        {s.coverUrl ? (
          <Image source={{ uri: s.coverUrl }} style={styles.cover} />
        ) : (
          <View style={[styles.cover, styles.coverEmpty]}>
            <MaterialCommunityIcons name="music-note" size={iconSize.sm} color={colors.faint} />
          </View>
        )}
        <Pressable style={styles.text} onPress={onOpen} accessibilityLabel="Abrir lo que suena">
          <Text testID="now-playing" numberOfLines={1} style={styles.title}>
            {s.title}
          </Text>
          <Text
            numberOfLines={player.error ? 4 : 1}
            style={[styles.artist, player.error ? { color: colors.red } : null]}
          >
            {player.error ?? s.artists}
          </Text>
        </Pressable>
        <SleepTimer player={player} />
        <Pressable
          accessibilityLabel="Aleatorio"
          accessibilityState={{ selected: player.shuffle }}
          hitSlop={8}
          onPress={() => player.setShuffle(!player.shuffle)}
        >
          <MaterialCommunityIcons
            name="shuffle-variant"
            size={iconSize.md}
            color={player.shuffle ? colors.pink : colors.muted}
          />
        </Pressable>
        <Pressable accessibilityLabel="Anterior" hitSlop={8} onPress={player.prev}>
          <MaterialCommunityIcons name="skip-previous" size={iconSize.md} color={colors.text} />
        </Pressable>
        <Pressable
          accessibilityLabel={player.playing ? 'Pausar' : 'Reproducir'}
          style={styles.play}
          onPress={player.toggle}
        >
          {player.loading ? (
            <ActivityIndicator color={colors.bg} />
          ) : (
            <MaterialCommunityIcons
              name={player.playing ? 'pause' : 'play'}
              size={iconSize.md}
              color={colors.bg}
              style={player.playing ? null : { marginLeft: 2 }}
            />
          )}
        </Pressable>
        <Pressable accessibilityLabel="Siguiente" hitSlop={8} onPress={player.next}>
          <MaterialCommunityIcons name="skip-next" size={iconSize.md} color={colors.text} />
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.sheet,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingBottom: 10
  },
  track: { height: 3, backgroundColor: colors.track },
  fill: { height: 3, backgroundColor: colors.pink },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingTop: 10
  },
  cover: { width: 46, height: 46, borderRadius: 8, backgroundColor: colors.skeleton },
  coverEmpty: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  artist: { color: colors.muted, fontSize: 13, marginTop: 2 },
  play: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center'
  }
})
