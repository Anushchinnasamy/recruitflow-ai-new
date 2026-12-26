/** Register the PWA service worker (production builds only, so dev HMR is never cached). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD) return
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Offline support is progressive enhancement — never break the app for it.
    })
  })
}
