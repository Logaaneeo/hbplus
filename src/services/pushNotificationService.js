import { supabase } from './supabase/client.js'


function getPublicVapidKey() {
  return String(
    import.meta.env.VITE_VAPID_PUBLIC_KEY || ''
  ).trim()
}


function urlBase64ToUint8Array(base64String) {
  const normalized = String(base64String || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')

  const padding =
    '='.repeat(
      (4 - normalized.length % 4) % 4
    )

  const rawData =
    window.atob(
      normalized + padding
    )

  return Uint8Array.from(
    [...rawData].map(
      character =>
        character.charCodeAt(0)
    )
  )
}


function assertBrowserPushSupport() {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined'
  ) {
    throw new Error(
      'Les notifications Push ne sont disponibles que dans le navigateur.'
    )
  }

  if (!('serviceWorker' in navigator)) {
    throw new Error(
      'Ce navigateur ne prend pas en charge les Service Workers.'
    )
  }

  if (!('PushManager' in window)) {
    throw new Error(
      'Ce navigateur ne prend pas en charge les notifications Push.'
    )
  }

  if (!('Notification' in window)) {
    throw new Error(
      'Les notifications ne sont pas disponibles sur ce navigateur.'
    )
  }
}


async function getAuthenticatedUser() {
  const {
    data,
    error,
  } =
    await supabase.auth.getUser()

  if (error) {
    throw error
  }

  const user = data?.user || null

  if (!user) {
    throw new Error(
      'Une connexion HB+ est nécessaire pour gérer les notifications.'
    )
  }

  return user
}


async function getServiceWorkerRegistration() {
  assertBrowserPushSupport()

  return navigator.serviceWorker.ready
}


export function isPushNotificationSupported() {
  return Boolean(
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}


export async function getPushNotificationStatus() {
  if (!isPushNotificationSupported()) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      serverRegistered: false,
      endpoint: null,
    }
  }

  const permission =
    Notification.permission

  let registration = null
  let subscription = null

  try {
    registration =
      await getServiceWorkerRegistration()

    subscription =
      await registration.pushManager
        .getSubscription()
  } catch (error) {
    console.warn(
      '[HB+] Lecture abonnement Push impossible :',
      error
    )
  }

  const endpoint =
    subscription?.endpoint || null

  let serverRegistered = false

  if (endpoint) {
    try {
      const {
        data: authData,
      } =
        await supabase.auth.getUser()

      const user =
        authData?.user || null

      if (user) {
        const {
          data,
          error,
        } =
          await supabase
            .from('push_subscriptions')
            .select('id')
            .eq('user_id', user.id)
            .eq('endpoint', endpoint)
            .maybeSingle()

        if (error) {
          throw error
        }

        serverRegistered =
          Boolean(data?.id)
      }
    } catch (error) {
      console.warn(
        '[HB+] Vérification abonnement Push serveur impossible :',
        error
      )
    }
  }

  return {
    supported: true,
    permission,
    subscribed: Boolean(subscription),
    serverRegistered,
    endpoint,
  }
}


export async function enablePushNotifications() {
  assertBrowserPushSupport()

  await getAuthenticatedUser()

  const publicVapidKey =
    getPublicVapidKey()

  if (!publicVapidKey) {
    throw new Error(
      'La clé publique VAPID HB+ n’est pas configurée.'
    )
  }

  let permission =
    Notification.permission

  if (permission === 'default') {
    permission =
      await Notification.requestPermission()
  }

  if (permission !== 'granted') {
    if (permission === 'denied') {
      throw new Error(
        'Les notifications sont bloquées dans les réglages du navigateur.'
      )
    }

    throw new Error(
      'L’autorisation des notifications n’a pas été accordée.'
    )
  }

  const registration =
    await getServiceWorkerRegistration()

  let subscription =
    await registration.pushManager
      .getSubscription()

  if (!subscription) {
    subscription =
      await registration.pushManager
        .subscribe({
          userVisibleOnly: true,
          applicationServerKey:
            urlBase64ToUint8Array(
              publicVapidKey
            ),
        })
  }

  const endpoint =
    subscription?.endpoint

  if (!endpoint) {
    throw new Error(
      'Le navigateur n’a pas retourné d’endpoint Push.'
    )
  }

  const subscriptionJson =
    JSON.stringify(
      subscription.toJSON()
    )

  const {
    data,
    error,
  } =
    await supabase.rpc(
      'upsert_push_subscription',
      {
        p_endpoint: endpoint,
        p_subscription:
          subscriptionJson,
      }
    )

  if (error) {
    throw error
  }

  if (!data?.ok) {
    throw new Error(
      'HB+ n’a pas pu enregistrer cet appareil pour les notifications.'
    )
  }

  return {
    ok: true,
    permission,
    endpoint,
    subscription,
    server: data,
  }
}


export async function disablePushNotifications() {
  assertBrowserPushSupport()

  const user =
    await getAuthenticatedUser()

  const registration =
    await getServiceWorkerRegistration()

  const subscription =
    await registration.pushManager
      .getSubscription()

  if (!subscription) {
    return {
      ok: true,
      unsubscribed: false,
      deleted: false,
    }
  }

  const endpoint =
    subscription.endpoint

  /*
   * On retire uniquement cet appareil.
   * Les autres appareils de la même utilisatrice
   * doivent conserver leur abonnement.
   */
  const {
    error: deleteError,
  } =
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id)
      .eq('endpoint', endpoint)

  if (deleteError) {
    throw deleteError
  }

  let unsubscribed = false

  try {
    unsubscribed =
      await subscription.unsubscribe()
  } catch (error) {
    /*
     * La ligne serveur est déjà retirée :
     * aucun Push HB+ ne pourra être envoyé
     * à cet endpoint depuis ce compte.
     */
    console.warn(
      '[HB+] Désabonnement navigateur incomplet :',
      error
    )
  }

  return {
    ok: true,
    unsubscribed,
    deleted: true,
    endpoint,
  }
}
