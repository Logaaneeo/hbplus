import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import {
  NavigationRoute,
  registerRoute,
} from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

/*
 * HB+ SERVICE WORKER
 *
 * Source unique :
 * - PWA / precache Workbox
 * - navigation SPA
 * - cache runtime existant
 * - notifications Web Push
 */

self.skipWaiting()
clientsClaim()

/*
 * Le manifeste est injecté automatiquement
 * par vite-plugin-pwa / Workbox au build.
 */
precacheAndRoute(self.__WB_MANIFEST)

cleanupOutdatedCaches()

/*
 * Fallback SPA existant.
 */
registerRoute(
  new NavigationRoute(
    createHandlerBoundToURL('/index.html')
  )
)

/*
 * Comportement historique conservé pour l'instant.
 *
 * IMPORTANT :
 * ce cache Supabase fera l'objet d'un chantier
 * de hardening séparé.
 */
registerRoute(
  /^https:\/\/.*supabase\.co\/.*/i,
  new NetworkFirst({
    cacheName: 'supabase-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 50,
        maxAgeSeconds: 300,
      }),
    ],
  }),
  'GET'
)

/*
 * WEB PUSH
 *
 * Payload serveur attendu :
 * {
 *   title,
 *   body,
 *   icon,
 *   url
 * }
 */
self.addEventListener('push', event => {
  let payload = {}

  try {
    payload = event.data
      ? event.data.json()
      : {}
  } catch (error) {
    console.error(
      '[HB+ SW] Payload push invalide :',
      error
    )

    payload = {
      body: event.data
        ? event.data.text()
        : '',
    }
  }

  const title =
    payload.title ||
    'HB+'

  const body =
    payload.body ||
    'Tu as quelque chose à voir dans HB+.'

  const icon =
    payload.icon ||
    '/icons/icon-192.png'

  const url =
    payload.url ||
    '/'

  event.waitUntil(
    self.registration.showNotification(
      title,
      {
        body,
        icon,
        badge: '/icons/icon-192.png',
        data: {
          url,
        },
      }
    )
  )
})

/*
 * Clic sur une notification :
 * - réutilise une fenêtre HB+ si possible ;
 * - sinon ouvre l'application.
 */
self.addEventListener(
  'notificationclick',
  event => {
    event.notification.close()

    const rawUrl =
      event.notification?.data?.url ||
      '/'

    const targetUrl =
      new URL(
        rawUrl,
        self.location.origin
      ).href

    event.waitUntil(
      (async () => {
        const windowClients =
          await self.clients.matchAll({
            type: 'window',
            includeUncontrolled: true,
          })

        for (const client of windowClients) {
          if (
            new URL(client.url).origin !==
            self.location.origin
          ) {
            continue
          }

          if ('navigate' in client) {
            try {
              await client.navigate(
                targetUrl
              )
            } catch (error) {
              console.warn(
                '[HB+ SW] Navigation fenêtre impossible :',
                error
              )
            }
          }

          if ('focus' in client) {
            return client.focus()
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(
            targetUrl
          )
        }

        return null
      })()
    )
  }
)
