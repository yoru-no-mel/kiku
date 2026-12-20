export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  ssr: false,
  modules: ['@nuxt/ui', '@pinia/nuxt'],
  css: ['~/assets/main.css'],
  colorMode: { preference: 'dark', fallback: 'dark' },
  app: {
    head: {
      title: 'kiku',
      meta: [{ name: 'description', content: 'A quiet home for your audio collection.' }],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/kiku.svg' }],
    },
  },
  nitro: {
    publicAssets: [
      { dir: './node_modules/pdfjs-dist/cmaps', baseURL: '/pdf/cmaps' },
      { dir: './node_modules/pdfjs-dist/standard_fonts', baseURL: '/pdf/standard_fonts' },
      { dir: './node_modules/pdfjs-dist/wasm', baseURL: '/pdf/wasm' },
    ],
    serverAssets: [{ baseName: 'kiku', dir: './server/database/migrations' }, { baseName: 'kiku-worker', dir: './.kiku-workers' }],
  },
})
