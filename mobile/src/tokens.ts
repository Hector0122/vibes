// Copiado de Hector0122/arcd_kit @ 0f2c6f2 (tokens.ts). No editar aquí: se actualiza copiándolo otra vez.
/**
 * arcd_kit — tokens compartidos entre las apps de producto (ver README.md
 * para la lista real de quién lo usa). Para web, `tokens.css` se genera
 * desde este archivo: `node scripts/build-tokens-css.mjs`.
 *
 * Filosofía: lo que se comparte es la ESTRUCTURA (grises, spacing, radios,
 * sombras, motion, escala tipográfica). Lo que NO se comparte a propósito
 * es el color de marca (`primary`/`accent`) — cada app conserva su propia
 * identidad dentro de la misma "familia" visual. Ver `brands` al final
 * y README.md para el razonamiento completo.
 *
 * Uso en cada app:
 *   import { createAppTheme, brands, motion, spacing, radius, type } from './tokens';
 *   const { light, dark } = createAppTheme(brands.varo);
 */

// ---------------------------------------------------------------------------
// Neutros — la misma rampa de grises en las 6 apps. Esto es lo que más
// "empareja" visualmente aunque cada una tenga su propio color de marca.
// ---------------------------------------------------------------------------
export const neutrals = {
  0: '#FFFFFF',
  50: '#F7F8F9',
  100: '#EEF0F2',
  200: '#DEE2E6',
  300: '#C3C9D0',
  400: '#9AA3AD',
  500: '#717A85',
  600: '#4E555F',
  700: '#343941',
  800: '#22262B',
  850: '#181B1F',
  900: '#101214',
  950: '#0A0B0D',
} as const;

// Semánticos: iguales en todas las apps. El primary/accent de marca NO
// vive aquí — así se evita lo que pasa hoy en Varo (verde de "progreso"
// haciendo doble función de color de marca y de estado "success").
export const semantic = {
  success: { light: '#2FBF71', dark: '#3ED88B' },
  danger: { light: '#E5484D', dark: '#FF6369' },
  warning: { light: '#F5A623', dark: '#FFC24B' },
  info: { light: '#4C8DFF', dark: '#6EA2FF' },
} as const;

// ---------------------------------------------------------------------------
// Paleta de marca — UN solo hex por nombre de color en TODO el sistema,
// sin excepciones. Antes cada app inventaba su propio tono de "amarillo"
// o "morado" y terminábamos con 3 amarillos y 2 morados casi idénticos.
// Ahora cada app referencia estos nombres — no vuelve a pasar.
//
// Cuando un color de marca coincide con un semántico (verde de Varo =
// success, rojo de GameVault = danger) NO se redefine el hex: se
// referencia el mismo valor de `semantic`, para que sea imposible que
// diverjan con el tiempo.
// ---------------------------------------------------------------------------
export const hues = {
  green: semantic.success.light, // Varo — ahorro = progreso, mismo verde que success
  azure: semantic.info.light, // Varo (acento) — mismo azul que info
  slateBlue: '#4A7DB8', // Vellum (acento) — azul apagado de "papel", distinto de azure a propósito
  blue: '#3B82F6', // Velody — azul vívido de marca (antes blue-500/600 de Tailwind, sin curar), distinto de azure/slateBlue a propósito
  teal: '#2BD4CE', // Vaulta / Veya / Vital
  purple: '#7B6BF5', // Vaulta / Veya / Velody / vibes (su violet-500 #8B5CF6 se unifica aquí)
  amber: semantic.warning.light, // GameVault / Vellum / Vital / viñeta — mismo ámbar que warning (Vellum web usaba #E2A33B)
  red: semantic.danger.light, // GameVault — mismo rojo que danger, sin excepción
  orange: '#F97316', // PokeV (acento) — naranja de llama
  pokeRed: '#EE1C25', // PokeV — rojo saturado de Pokéball, distinto a propósito del `red` (=danger, más apagado/rosado)
  coral: '#D85A30', // viñeta — coral de lápiz, más oscuro y rojizo que `orange`; 3.9:1 con blanco, 5.1:1 sobre el fondo oscuro
  pink: '#EC4899', // vibes — su pink-500 de Tailwind; 3.5:1 con blanco, 5.6:1 sobre el fondo oscuro
} as const;

// ---------------------------------------------------------------------------
// Spacing — grid de 4pt
// ---------------------------------------------------------------------------
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 64,
} as const;

// ---------------------------------------------------------------------------
// Radios — misma "personalidad de esquina" en todas las apps
// ---------------------------------------------------------------------------
export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

// ---------------------------------------------------------------------------
// Tamaño de icono — mismo problema que los radios: sin una escala, cada
// pantalla mete un número a ojo (13, 16, 18, 20, 22...) y el resultado son
// iconos que se ven "chiquitos" al lado de texto normal en unas pantallas
// y bien en otras. `md` (22) es el default para casi todo — tab bars,
// headers, botones de acción; usa `sm` solo para iconos realmente
// secundarios/inline, nunca por debajo de eso.
// ---------------------------------------------------------------------------
export const iconSize = {
  sm: 18, // secundario / inline junto a texto pequeño (badges, chips)
  md: 22, // default — tabs, headers, botones de acción, la mayoría de los casos
  lg: 28, // avatares chicos, iconos destacados de una card
  xl: 48, // empty states / hero
} as const;

// ---------------------------------------------------------------------------
// Elevación / sombra (RN: shadow* + elevation para Android)
// ---------------------------------------------------------------------------
export const elevation = {
  none: {},
  sm: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  lg: {
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
} as const;

// ---------------------------------------------------------------------------
// Motion — el token que hoy no existe en NINGUNA app y que más se nota
// cuando falta: cada pantalla anima "a su manera". Usar con Reanimated
// (Easing.bezier(...)) o react-native-reanimated withSpring.
// ---------------------------------------------------------------------------
export const motion = {
  duration: {
    instant: 100, // micro-feedback (checkbox, toggle)
    fast: 150, // hover/press states, cambios de tab
    base: 220, // default para casi todo (abrir modal, expandir card)
    slow: 350, // transiciones de pantalla completa
    deliberate: 500, // momentos "hero": onboarding, celebración, empty state
  },
  // Cubic-bezier listos para Easing.bezier(x1,y1,x2,y2) de Reanimated
  easing: {
    standard: [0.2, 0, 0, 1] as [number, number, number, number],
    decelerate: [0, 0, 0, 1] as [number, number, number, number],
    accelerate: [0.3, 0, 1, 1] as [number, number, number, number],
  },
  spring: {
    press: { damping: 18, stiffness: 220, mass: 0.9 }, // botones, tap feedback
    gentle: { damping: 20, stiffness: 140, mass: 1 }, // cards, modales
  },
} as const;

// ---------------------------------------------------------------------------
// Tipografía
// ---------------------------------------------------------------------------
// Regla: Archivo Black y IBM Plex Mono son la "firma" — se usan con
// moderación (igual que ya haces en el portfolio). El texto de lectura
// larga (párrafos, listas) se queda en la fuente del sistema por
// legibilidad — especialmente crítico en Vellum, que es un lector.
export const fontFamily = {
  display: 'ArchivoBlack-Regular', // headlines, empty states, números hero
  mono: 'IBMPlexMono-Medium', // labels, cifras, badges, timestamps, nav
  body: undefined, // system default a propósito (San Francisco / Roboto)
} as const;

export const type = {
  display: { fontSize: 34, lineHeight: 40, fontFamily: fontFamily.display },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '700' as const },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' as const },
  bodySm: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  // Sin `fontWeight` a propósito: en Android, `fontFamily` custom + `fontWeight`
  // hace que RN busque una variante de peso que no existe como archivo y cae en
  // silencio a la fuente del sistema (visto en PokeV, RN 0.86). El .ttf de IBM
  // Plex Mono ya es "Medium".
  label: { fontSize: 12, lineHeight: 16, fontFamily: fontFamily.mono },
  caption: { fontSize: 11, lineHeight: 14, fontFamily: fontFamily.mono },
} as const;

// ---------------------------------------------------------------------------
// Theme factory — mismo shape que ya usa Vaulta (el más completo hoy),
// así la migración de cada app es mecánica: solo cambian primary/accent.
// ---------------------------------------------------------------------------
// `onPrimary` opcional: override explícito; si falta, sale de `onColor(primary)`.
export type BrandAccent = { primary: string; accent: string; onPrimary?: string };

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const int = parseInt(full, 16);
  /* eslint-disable no-bitwise -- plain RGB channel extraction from a hex int */
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  /* eslint-enable no-bitwise */
}

// rgba(hex, alpha) — para fondos "soft" de badges/highlights sin depender
// de que cada app lo reinvente (Vellum ya tenía su propio accentSoft suelto).
// Exportado: úsalo también para tintes de estado (ver GameVault StatusBadge).
export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Contraste WCAG entre dos hex (1 a 21).
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = hexToRgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Texto sobre un relleno de marca: blanco mientras llegue a 3:1 (mínimo WCAG
// para texto grande / controles); si no, casi-negro. Sale oscuro en teal (Vaulta,
// Vital) y en el verde de Varo, pero Varo lo fija en blanco (ver `brands.varo`).
export function onColor(fill: string): string {
  return contrast(fill, neutrals[0]) >= 3 ? neutrals[0] : neutrals[950];
}

// Opacidad de los fondos "soft" (`primarySoft`/`accentSoft`) por modo.
export const softAlpha = { light: 0.12, dark: 0.22 } as const;

// Tipo explícito para que TypeScript compare `light`/`dark` estructuralmente
// como `string`, no como los tipos-literal que arrastra `neutrals` (que es
// `as const`) — sin esto, asignar el objeto "equivocado" (claro en vez de
// oscuro) no marcaba error de tipos donde debería.
export type AppThemeColors = {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderLight: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  onPrimary: string; // texto/iconos sobre `primary` (ver `onColor`)
  accent: string;
  accentSoft: string;
  success: string;
  danger: string;
  warning: string;
  info: string;
  overlay: string;
  inputBg: string;
  cardBg: string;
  skeleton: string;
};

export function createAppTheme(brand: BrandAccent) {
  const light: AppThemeColors = {
    background: neutrals[0],
    surface: neutrals[50],
    surfaceAlt: neutrals[100],
    border: neutrals[200],
    borderLight: neutrals[100],
    text: neutrals[900],
    textSecondary: neutrals[600],
    textTertiary: neutrals[500],
    textMuted: neutrals[400],
    primary: brand.primary,
    primarySoft: hexToRgba(brand.primary, softAlpha.light),
    onPrimary: brand.onPrimary ?? onColor(brand.primary),
    accent: brand.accent,
    accentSoft: hexToRgba(brand.accent, softAlpha.light),
    success: semantic.success.light,
    danger: semantic.danger.light,
    warning: semantic.warning.light,
    info: semantic.info.light,
    overlay: 'rgba(10,11,13,0.4)',
    inputBg: neutrals[0],
    cardBg: neutrals[50],
    skeleton: neutrals[200],
  };

  const dark: AppThemeColors = {
    background: neutrals[950],
    surface: neutrals[900],
    surfaceAlt: neutrals[850],
    border: neutrals[700],
    borderLight: neutrals[800],
    text: neutrals[50],
    textSecondary: neutrals[400],
    textTertiary: neutrals[500],
    textMuted: neutrals[600],
    primary: brand.primary,
    primarySoft: hexToRgba(brand.primary, softAlpha.dark),
    onPrimary: brand.onPrimary ?? onColor(brand.primary),
    accent: brand.accent,
    accentSoft: hexToRgba(brand.accent, softAlpha.dark),
    success: semantic.success.dark,
    danger: semantic.danger.dark,
    warning: semantic.warning.dark,
    info: semantic.info.dark,
    overlay: 'rgba(0,0,0,0.7)',
    inputBg: neutrals[850],
    cardBg: neutrals[900],
    skeleton: neutrals[800],
  };

  return { light, dark };
}

export type AppTheme = ReturnType<typeof createAppTheme>;
export type ThemeColors = AppTheme['light'];

// ---------------------------------------------------------------------------
// Colores de marca por app — la única diferencia real entre productos.
// Cada valor viene de `hues`, nunca un hex suelto — así no se puede
// colar un "casi-amarillo" o "casi-morado" nuevo por accidente.
// ---------------------------------------------------------------------------
export const brands = {
  // onPrimary blanco por decisión de Héctor (dic 2026), aunque da 2.5:1 sobre el verde.
  varo: { primary: hues.green, accent: hues.azure, onPrimary: neutrals[0] }, // finanzas
  gamevault: { primary: hues.red, accent: hues.amber }, // backlog de juegos / ofertas (antes `vaultgaming`) — el mismo rojo que danger
  vaulta: { primary: hues.teal, accent: hues.purple }, // fotos
  vellum: { primary: hues.amber, accent: hues.slateBlue }, // lector — el ámbar lo identifica; antes primary slateBlue y un dorado propio (#D9A441, luego #E2A33B en web)
  veya: { primary: hues.purple, accent: hues.teal }, // pelis/series/anime — antes usaba su propio morado/teal
  velody: { primary: hues.blue, accent: hues.purple }, // música — auditado 2026-08-11: el color real en uso es un degradado azul→morado (título, CTAs), no naranja/ámbar como se documentó antes sin auditar el código
  pokev: { primary: hues.pokeRed, accent: hues.orange }, // colección de cartas Pokémon — rojo de Pokéball + naranja de llama
  vital: { primary: hues.teal, accent: hues.amber }, // equilibrio personal — calma (teal) + calidez (ámbar)
  vineta: { primary: hues.coral, accent: hues.amber }, // dibujo — coral de su cuaderno + el dorado de sus estrellas
  vibes: { primary: hues.pink, accent: hues.purple }, // música — rosa de sus acciones + el violeta de su degradado
} as const satisfies Record<string, BrandAccent>;
