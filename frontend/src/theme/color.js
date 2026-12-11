/**
 * Theme colour engine (pure, no DOM): turns a handful of theme colours into the CSS variables
 * every Tailwind colour class reads. Used at runtime (ThemeContext), by the pre-paint script in
 * index.html (via localStorage cache) and by scripts/build-theme-css.mjs for the static defaults.
 *
 * Two variable families per palette:
 *   --c-<name>-<shade>  fills (backgrounds, borders, rings)
 *   --t-<name>-<shade>  text
 * In light mode they are equal. In dark mode fills 50–300 become dark tints (subtle surfaces) while
 * text 500–950 becomes light (readable on dark cards). Mid fills (buttons) stay saturated.
 */

export const DEFAULT_THEME = {
  primary: '#5145CD',
  secondary: '#3B82F6',
  accent: '#8B5CF6',
  background: '#F8FAFC',
  card: '#FFFFFF',
  darkBackground: '#111827',
  darkCard: '#1F2937',
};

export const STATUS_COLORS = { success: '#16A34A', warning: '#F59E0B', danger: '#DC2626' };
export const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// Neutral (slate) — light fills and light-mode text.
const SLATE = { 50: '#F8FAFC', 100: '#F1F5F9', 200: '#E2E8F0', 300: '#CBD5E1', 400: '#94A3B8', 500: '#64748B', 600: '#475569', 700: '#334155', 800: '#1E293B', 900: '#0F172A', 950: '#020617' };
// Light-mode text: 300/400 nudged darker so secondary text keeps ≥ 4.5:1 on white.
const SLATE_TEXT = { ...SLATE, 300: '#94A3B8', 400: '#64748B', 500: '#56657A' };
// Dark-mode text: light inks; 300 stays a quiet "faint" tone.
const SLATE_TEXT_DARK = { 50: '#F8FAFC', 100: '#F1F5F9', 200: '#E2E8F0', 300: '#7C8AA0', 400: '#94A3B8', 500: '#A8B4C4', 600: '#C0C9D6', 700: '#D4DBE4', 800: '#E5E9EF', 900: '#F3F5F8', 950: '#FFFFFF' };

// ---------- conversions ----------
export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const isHex = (v) => /^#[0-9a-fA-F]{6}$/.test(String(v || ''));

const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const fromLin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab([r, g, b]) {
  const [lr, lg, lb] = [toLin(r), toLin(g), toLin(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [fromLin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

/** Perceptual mix: t = share of `b` (0 → a, 1 → b). */
export function mix(a, b, t) {
  const [x, y] = [toOklab(hexToRgb(a)), toOklab(hexToRgb(b))];
  return rgbToHex(fromOklab(x.map((v, i) => v + (y[i] - v) * t)));
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Tonal scale with `base` at `baseShade` (500 or 600): tints toward white above, shades toward black below. */
export function scale(base, baseShade = 600) {
  const TINT = { 50: 0.95, 100: 0.89, 200: 0.78, 300: 0.6, 400: 0.38, 500: 0.18 };
  const SHADE = baseShade === 600 ? { 700: 0.16, 800: 0.32, 900: 0.46, 950: 0.6 } : { 600: 0.14, 700: 0.28, 800: 0.42, 900: 0.54, 950: 0.66 };
  const out = {};
  for (const s of SHADES) {
    if (s === baseShade) out[s] = base.toUpperCase();
    else if (s < baseShade) out[s] = mix(base, '#FFFFFF', TINT[s]);
    else out[s] = mix(base, '#000000', SHADE[s]);
  }
  return out;
}

/** Light-mode text: if the 600 step can't reach 4.5:1 on the card (amber, green…), darken text one step. */
function lightText(light, card) {
  if (contrast(light[600], card) >= 4.5) return light;
  return { ...light, 400: light[500], 500: light[600], 600: light[700], 700: light[800], 800: light[900], 900: light[950] };
}

function darkFill(light, card) {
  return {
    ...light,
    50: mix(card, light[500], 0.14),
    100: mix(card, light[500], 0.22),
    200: mix(card, light[500], 0.32),
    300: mix(card, light[500], 0.48),
  };
}
function darkText(light) {
  return { ...light, 500: light[400], 600: light[300], 700: light[300], 800: light[200], 900: light[100], 950: light[50] };
}

const rgbVar = (hex) => hexToRgb(hex).join(' ');

/**
 * Build every CSS variable for one mode.
 * theme: { primary, secondary, accent, background, card, darkBackground, darkCard }
 */
export function buildThemeVars(theme = {}, mode = 'light') {
  const t = { ...DEFAULT_THEME, ...Object.fromEntries(Object.entries(theme).filter(([, v]) => isHex(v))) };
  const dark = mode === 'dark';
  const bg = dark ? t.darkBackground : t.background;
  const card = dark ? t.darkCard : t.card;

  const palettes = {
    brand: scale(t.primary, 600),
    accent: scale(t.accent, 500),
    secondary: scale(t.secondary, 500),
    success: scale(STATUS_COLORS.success, 600),
    warning: scale(STATUS_COLORS.warning, 500),
    danger: scale(STATUS_COLORS.danger, 600),
  };
  const vars = {};
  for (const [name, light] of Object.entries(palettes)) {
    const fill = dark ? darkFill(light, card) : light;
    const text = dark ? darkText(light) : lightText(light, card);
    SHADES.forEach((s) => {
      vars[`--c-${name}-${s}`] = rgbVar(fill[s]);
      vars[`--t-${name}-${s}`] = rgbVar(text[s]);
    });
  }

  // Neutral
  const navyFill = dark
    ? { ...SLATE, 50: mix(card, '#FFFFFF', 0.05), 100: mix(card, '#FFFFFF', 0.1), 200: mix(card, '#FFFFFF', 0.17), 300: mix(card, '#FFFFFF', 0.27), 400: mix(card, '#FFFFFF', 0.4) }
    : SLATE;
  const navyText = dark ? SLATE_TEXT_DARK : SLATE_TEXT;
  SHADES.forEach((s) => {
    vars[`--c-navy-${s}`] = rgbVar(navyFill[s]);
    vars[`--t-navy-${s}`] = rgbVar(navyText[s]);
  });

  // Lavender: primary-tinted subtle surfaces
  const lav = dark ? [0.08, 0.13, 0.2, 0.3, 0.42] : [0.035, 0.07, 0.13, 0.24, 0.38];
  [50, 100, 200, 300, 400].forEach((s, i) => {
    const v = rgbVar(mix(dark ? card : '#FFFFFF', t.primary, lav[i]));
    vars[`--c-lavender-${s}`] = v;
    vars[`--t-lavender-${s}`] = v;
  });
  [500, 600, 700, 800, 900, 950].forEach((s) => {
    vars[`--c-lavender-${s}`] = vars[`--c-brand-${s}`];
    vars[`--t-lavender-${s}`] = vars[`--t-brand-${s}`];
  });

  vars['--c-surface'] = rgbVar(card);
  vars['--c-bg'] = rgbVar(bg);
  // Readable text on primary-coloured buttons, whatever primary an admin picks.
  vars['--on-brand'] = contrast('#FFFFFF', palettes.brand[600]) >= 4.5 ? '255 255 255' : '15 23 42';
  vars['--hero-a'] = rgbVar(dark ? mix(bg, t.primary, 0.22) : mix('#FFFFFF', t.primary, 0.12));
  vars['--hero-b'] = rgbVar(dark ? mix(bg, t.secondary, 0.16) : mix('#FFFFFF', t.secondary, 0.1));
  vars['--scrollbar'] = rgbVar(dark ? mix(card, '#FFFFFF', 0.2) : SLATE[300]);
  return vars;
}

/** Hex values charts need (Recharts takes plain colours). */
export function chartColors(theme = {}, mode = 'light') {
  const t = { ...DEFAULT_THEME, ...theme };
  const dark = mode === 'dark';
  const card = dark ? t.darkCard : t.card;
  return {
    axis: dark ? '#94A3B8' : '#64748B',
    grid: dark ? mix(card, '#FFFFFF', 0.12) : '#E2E8F0',
    cursor: dark ? mix(card, '#FFFFFF', 0.3) : '#CBD5E1',
    tooltipBg: card,
    tooltipText: dark ? '#F3F5F8' : '#0F172A',
    tooltipBorder: dark ? mix(card, '#FFFFFF', 0.12) : '#E2E8F0',
    track: dark ? mix(card, '#FFFFFF', 0.1) : mix('#FFFFFF', t.primary, 0.08),
  };
}

/** Contrast checks shown to admins before saving a theme. */
export function themeChecks(theme) {
  const t = { ...DEFAULT_THEME, ...theme };
  const brand = scale(t.primary, 600);
  return [
    { label: 'Button text on primary', ratio: contrast(contrast('#FFFFFF', brand[600]) >= 4.5 ? '#FFFFFF' : '#0F172A', brand[600]), min: 4.5 },
    { label: 'Primary links on light cards', ratio: contrast(brand[600], t.card), min: 4.5 },
    { label: 'Body text on light background', ratio: contrast('#0F172A', t.background), min: 7 },
    { label: 'Body text on dark cards', ratio: contrast('#F3F5F8', t.darkCard), min: 7 },
    { label: 'Primary links on dark cards', ratio: contrast(brand[300], t.darkCard), min: 4.5 },
  ].map((c) => ({ ...c, ratio: Math.round(c.ratio * 10) / 10, pass: c.ratio >= c.min }));
}
