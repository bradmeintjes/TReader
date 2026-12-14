import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// APP_VERSION is set by CI (e.g. "0.1.0" or "0.1.0-nightly.42"); falls back to "dev".
export default defineConfig({
  plugins: [svelte()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? 'dev'),
  },
})
