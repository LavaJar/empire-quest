/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'empire-gold': '#C9A84C',
        'empire-gold-light': '#E8D48B',
        'empire-gold-dark': '#8B6914',
        'empire-dark': '#1A1410',
        'empire-panel': '#2A2218',
        'empire-panel-light': '#3D3328',
        'empire-border': '#5C4A32',
        'empire-red': '#8B2500',
        'empire-green': '#2E5A1E',
        'empire-blue': '#1E3A5F',
      },
      fontFamily: {
        serif: ['"Palatino Linotype"', 'Palatino', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};