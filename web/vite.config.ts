import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base './' — относительные пути: сайт работает и в подпапке GitHub Pages, и с любого другого хостинга
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
