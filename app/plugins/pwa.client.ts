export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator)) return

  const register = () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline support is best-effort; the app still works without a service worker.
    })
  }

  if (document.readyState === 'complete') {
    register()
  } else {
    window.addEventListener('load', register, { once: true })
  }
})
