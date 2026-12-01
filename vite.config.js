import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'HB+ — Hygiène Mentale Plus',
        short_name: 'HB+',
        description: 'Ton second cerveau pour solopreneur. Décharge, priorise, avance.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#08060d',
        theme_color: '#08060d',
        lang: 'fr',

        /*
         * Raccourcis système de la PWA.
         *
         * Android peut notamment les afficher lors
         * d'un appui long sur l'icône HB+ installée.
         */
        shortcuts: [
          {
            name: 'Décharger',
            short_name: 'Décharger',
            description:
              'Vider rapidement ce que j’ai en tête.',
            url: '/?mobile=decharge',
            icons: [
              {
                src: '/icons/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
              },
            ],
          },
          {
            name: 'Voir mon TOP 3',
            short_name: 'TOP 3',
            url: '/?mobile=top3',
            icons: [
              {
                src: '/icons/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
              },
            ],
          },
        ],

        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      injectManifest: {
        globPatterns: [
          '**/*.{js,css,html,svg,png,woff2}',
        ],
      },
    }),
  ],
})
