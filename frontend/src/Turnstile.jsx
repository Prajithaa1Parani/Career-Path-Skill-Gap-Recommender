import { useEffect, useRef, useState } from 'react'
import { TURNSTILE_SITE_KEY, savePass } from './humanCheck'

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
  const [status, setStatus] = useState('')

  useEffect(() => {
    let widgetId = null
    let cancelled = false

    async function verify(token) {
      setStatus('Verifying…')
      try {
        const response = await fetch(`${apiUrl}/verify-human`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token })
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!cancelled) setStatus('')
        savePass(data)
      } catch (err) {
        if (cancelled) return
        setStatus(err.message || 'Human check failed. Please try again')
        if (widgetId !== null) window.turnstile.reset(widgetId)
      }
    }

    loadScript()
      .then(() => {
        if (cancelled || !boxRef.current) return
        widgetId = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          callback: verify,
          'error-callback': () => setStatus('Human check could not run. Please refresh the page')
        })
      })
      .catch(() => setStatus('Human check could not load. Please refresh the page'))

    return () => {
      cancelled = true
      if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [apiUrl])

  return (
    <div className="turnstile">
      <div ref={boxRef} />
      {status && <p className="turnstile-status">{status}</p>}
    </div>
  )
}

export default Turnstile
