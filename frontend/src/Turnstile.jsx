import { useEffect, useRef, useState } from 'react'
import { TURNSTILE_SITE_KEY, onPassChange, savePass } from './humanCheck'

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

// Loads Cloudflare's Turnstile script once for the whole page
let scriptPromise = null
function loadScript() {
  if (window.turnstile) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_URL
      script.async = true
      script.onload = resolve
      script.onerror = () => {
        scriptPromise = null
        reject(new Error('Turnstile could not load'))
      }
      document.head.appendChild(script)
    })
  }
  return scriptPromise
}

// VISIBLE CLOUDFLARE TURNSTILE BOX
// When Cloudflare is happy, the token is checked by our backend,
// which returns the 30 minute human pass.
function Turnstile({ apiUrl }) {
  const boxRef = useRef(null)
  const widgetRef = useRef(null)
  const [status, setStatus] = useState(null) // { text, error }

  useEffect(() => {
    let widgetId = null
    let cancelled = false

    async function verify(token) {
      setStatus({ text: 'Verifying…', error: false })
      try {
        const response = await fetch(`${apiUrl}/verify-human`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token })
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!cancelled) setStatus(null)
        savePass(data)
      } catch (err) {
        // No automatic reset here: it would loop if the server is unreachable
        if (!cancelled) setStatus({ text: err.message || 'Human check failed', error: true })
      }
    }

    // Pass expired or rejected: run the check again in the same box
    const stopListening = onPassChange((valid) => {
      if (!valid && widgetId !== null) window.turnstile.reset(widgetId)
    })

    loadScript()
      .then(() => {
        if (cancelled || !boxRef.current) return
        widgetId = widgetRef.current = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          size: 'normal',
          callback: verify,
          'error-callback': () => setStatus({ text: 'Human check could not run', error: true })
        })
      })
      .catch(() => setStatus({ text: 'Human check could not load. Please refresh the page', error: true }))

    return () => {
      cancelled = true
      stopListening()
      if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [apiUrl])

  return (
    <div className="turnstile">
      <div ref={boxRef} />
      {status && (
        <p className={status.error ? 'turnstile-status error' : 'turnstile-status'}>
          {status.text}
          {status.error && (
            <button
              className="turnstile-retry"
              onClick={() => {
                setStatus(null)
                if (window.turnstile && widgetRef.current !== null) window.turnstile.reset(widgetRef.current)
                else window.location.reload()
              }}
            >
              Try again
            </button>
          )}
        </p>
      )}
    </div>
  )
}

export default Turnstile
