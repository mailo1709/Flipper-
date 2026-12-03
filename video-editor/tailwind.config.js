/** @type {import('tailwindcss').Config} */
// Alle UI-Farben kommen aus CSS-Variablen in src/index.css (:root) – dort zentral änderbar.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Flächen: 950 = tiefster Hintergrund … 500 = hellste Fläche
        ink: { 950: v('ui-950'), 900: v('ui-900'), 800: v('ui-800'), 700: v('ui-700'), 600: v('ui-600'), 500: v('ui-500') },
        // Text- und Rahmengrau (ersetzt das bläuliche „slate“ von Tailwind)
        slate: { 50: v('tx-50'), 100: v('tx-100'), 200: v('tx-200'), 300: v('tx-300'), 400: v('tx-400'), 500: v('tx-500'), 600: v('tx-600'), 700: v('tx-700'), 800: v('tx-800'), 900: v('tx-900') },
        // Hervorhebung (ausgewählt/aktiv) – neutral hell
        accent: { DEFAULT: v('accent'), 600: v('accent-600'), fg: v('accent-fg') },
        // Gezielte Akzentfarben
        hot: v('danger'),
        cut: v('cut'),
        warn: v('warn'),
        ok: v('ok'),
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
