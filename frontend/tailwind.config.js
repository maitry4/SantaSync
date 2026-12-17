/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: '#f3e6d0',
        cream: '#f8efdf',
        xmasred: '#c8302b',
        xmasdeep: '#8f1f1b',
        cocoa: '#4a2c22',
        gold: '#e8a24a',
      },
      fontFamily: {
        display: ['Grandstander', 'Comic Sans MS', 'cursive'],
        hand: ['Itim', 'Grandstander', 'Comic Sans MS', 'cursive'],
      },
    },
  },
  plugins: [],
}
