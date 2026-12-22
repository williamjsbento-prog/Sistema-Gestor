/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#3B5BDB', dark: '#2F4AC0' },
        roxo: '#7048E8',
        marinho: '#1E1B4B',
        lavanda: '#EEF0FF',
        fundo: '#F8F9FC',
        texto: { DEFAULT: '#1F2937', sec: '#6B7280' },
        borda: '#E5E7EB',
        farol: { verde: '#12B886', amarelo: '#F59F00', vermelho: '#E03131', cinza: '#ADB5BD' },
      },
      borderRadius: { card: '12px' },
      backgroundImage: { marca: 'linear-gradient(135deg, #3B5BDB 0%, #7048E8 100%)' },
    },
  },
  plugins: [],
};
