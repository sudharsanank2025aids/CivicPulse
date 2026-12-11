import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) {
            return 'react-vendor'
          }
          if (/\/node_modules\/(react-router|react-router-dom)\//.test(id)) {
            return 'router-vendor'
          }
          if (/\/node_modules\/(i18next|react-i18next)\//.test(id)) {
            return 'i18n-vendor'
          }
          if (/\/node_modules\/axios\//.test(id)) {
            return 'http-vendor'
          }
          return undefined
        },
      },
    },
  },
})

