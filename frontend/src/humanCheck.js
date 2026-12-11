// HUMAN CHECK (Cloudflare Turnstile)
// After the Turnstile box is passed, the backend gives a "human pass"
// valid for 30 minutes. It is kept for this browser tab and sent with
// every API request. When it runs out, the Turnstile box asks again.

// Public site key from Cloudflare (Turnstile -> your widget).
// 1x00000000000000000000AA is Cloudflare's test key: it always passes.
export const TURNSTILE_SITE_KEY = '1x00000000000000000000AA'

const STORAGE_KEY = 'careerlens-human-pass'
const listeners = new Set()

let current = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
})()

function notify() {
  listeners.forEach((listener) => listener(hasPass()))
}

export function hasPass() {
  return Boolean(current && current.expires * 1000 > Date.now() + 5000)
}

export function savePass(data) {
  // Backend without Turnstile configured (local development): no pass needed
  current = data.enabled
    ? { pass: data.pass, expires: data.expires }
    : { pass: '', expires: Date.now() / 1000 + 24 * 3600 }
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  notify()
}

export function clearPass() {
  current = null
  sessionStorage.removeItem(STORAGE_KEY)
  notify()
}

export function onPassChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Sends a request to the API with the human pass attached.
// Throws an Error with the server's message when the request fails.
export async function apiRequest(url, options, fallbackError) {
  if (!hasPass()) {
    clearPass()
    throw new Error('Please complete the human check above')
  }

  const response = await fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), ...(current.pass ? { 'X-Human-Pass': current.pass } : {}) }
  })

  const data = await response.json()

  // The pass was rejected (e.g. expired): show the Turnstile box again
  if (response.status === 403 && data.code === 'human_check') clearPass()

  if (!response.ok) throw new Error(data.error || fallbackError)

  return data
}
