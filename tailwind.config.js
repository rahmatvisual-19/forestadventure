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
          DEFAULT: '#f7f5ef',
          card: '#ffffff',
          muted: '#eae6db',
        },
        amber: {
          DEFAULT: '#f2b01e',
          dark: '#d1930e',
        },
        brandgreen: {
          DEFAULT: '#25663b',
          dark: '#1c4f2d',
        },
        brandred: {
          DEFAULT: '#b3341f',
          dark: '#8f2716',
        },
      },
      fontFamily: {
        heading: ['"Barlow Condensed"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
