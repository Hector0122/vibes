import { brands, createAppTheme, fontFamily, iconSize } from './tokens'

// Colores de arcd_kit, marca vibes (rosa primary, morado accent). La app solo tiene modo oscuro.
const kit = createAppTheme(brands.vibes).dark

export const colors = {
  bg: kit.background,
  surface: kit.surfaceAlt,
  surfaceHi: kit.borderLight,
  border: kit.borderLight,
  text: kit.text,
  muted: kit.textSecondary,
  faint: kit.textTertiary,
  violet: kit.accent,
  violetSoft: kit.accentSoft,
  pink: kit.primary,
  pinkSoft: kit.primarySoft,
  onPink: kit.onPrimary,
  red: kit.danger,
  green: kit.success,
  sheet: kit.surfaceAlt,
  overlay: kit.overlay,
  skeleton: kit.skeleton,
  track: kit.border
}

export { iconSize }

/** Archivo Black para títulos, IBM Plex Mono para tiempos y etiquetas (sin fontWeight: en Android lo rompe). */
export const fonts = { display: fontFamily.display, mono: fontFamily.mono }

export const fmtTime = (sec: number | null | undefined): string =>
  sec == null || !Number.isFinite(sec) ? '' : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
