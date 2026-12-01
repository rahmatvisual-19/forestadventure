/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        pine: {
          DEFAULT: '#12291c',
          light: '#1c3d2a',
          dark: '#0b1911',
          surface: '#132a1d',
        },
        offwhite: {
          DEFAULT: '#f5f6f1',
          card: '#ffffff',
          muted: '#e8eae1',
        },
        amber: {
          DEFAULT: '#f2b01e',
          dark: '#c98e0b',
        },
        brandgreen: {
          DEFAULT: '#2e7d46',
          dark: '#236136',
        },
        brandred: {
          DEFAULT: '#b3341f',
          dark: '#8f2716',
        },
      },
      fontFamily: {
        heading: ['"Barlow Condensed"', 'sans-serif'],
        sans: ['"Inter"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
