/** @type {import('tailwindcss').Config} */
// Every app colour reads a CSS variable set by the theme engine (src/theme/color.js):
//   --c-*  fills/borders/rings     --t-*  text (lighter inks in dark mode)
// Defaults live in src/theme/theme-default.css; admins/members change them at runtime.
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const ramp = (kind, name) => Object.fromEntries(SHADES.map((s) => [s, `rgb(var(--${kind}-${name}-${s}) / <alpha-value>)`]));
const PALETTES = {
  navy: 'navy', brand: 'brand', lavender: 'lavender', accent: 'accent', secondary: 'secondary',
  success: 'success', warning: 'warning', danger: 'danger',
  // status-named Tailwind colours used across the app follow the theme's status palette
  emerald: 'success', amber: 'warning', rose: 'danger', sky: 'secondary',
};
const colorsFor = (kind) => Object.fromEntries(Object.entries(PALETTES).map(([k, v]) => [k, ramp(kind, v)]));

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
      },
      colors: {
        ...colorsFor('c'),
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        canvas: 'rgb(var(--c-bg) / <alpha-value>)',
        'on-brand': 'rgb(var(--on-brand) / <alpha-value>)',
      },
      textColor: { ...colorsFor('t') },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--shadow) / .05), 0 4px 16px rgb(var(--shadow) / .07)',
        lift: '0 2px 4px rgb(var(--shadow) / .07), 0 12px 32px rgb(var(--c-brand-900) / .14)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        'scale-in': { '0%': { opacity: 0, transform: 'scale(.96)' }, '100%': { opacity: 1, transform: 'none' } },
        shimmer: { '0%': { transform: 'translateX(-100%)' }, '60%, 100%': { transform: 'translateX(100%)' } },
        'soft-pulse': { '0%, 100%': { boxShadow: '0 0 0 0 rgb(var(--c-brand-500) / .45)' }, '50%': { boxShadow: '0 0 0 8px rgb(var(--c-brand-500) / 0)' } },
      },
      animation: { 'fade-up': 'fade-up .35s ease-out both', 'scale-in': 'scale-in .18s ease-out both', shimmer: 'shimmer 2.4s ease-in-out infinite', 'soft-pulse': 'soft-pulse 2.2s ease-in-out infinite' },
    },
  },
  plugins: [],
};
