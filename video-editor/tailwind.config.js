/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#07090e', 900: '#0b0f17', 800: '#121826', 700: '#1a2234', 600: '#25304a', 500: '#3a4766' },
        accent: { DEFAULT: '#22d3ee', 600: '#0891b2' },
        hot: '#f43f5e',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
