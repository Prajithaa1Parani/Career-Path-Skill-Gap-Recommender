import { useEffect, useRef, useState } from 'react'
import './advisor.css'

// Questions shown as one-click buttons before the user types anything
const SUGGESTIONS = [
  'Which role suits me best and why?',
  'Give me a 3-month plan for my best match',
  'Which missing skill should I learn first?',
  'What projects should I build for my resume?'
]

// AI CAREER ADVISOR
// A chat box that sends the user's question together with their
// CareerLens analysis to the backend, which asks Google Gemini
function AdvisorChat({ apiUrl, analysis }) {
  const [messages, setMessages] = useState([]) // { role: 'user' | 'assistant', text }
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const logRef = useRef(null)

  // Keeps the newest message in view
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [messages, sending])

  async function send(text) {
    const question = text.trim()
    if (!question || sending) return

    const history = messages
    setMessages([...history, { role: 'user', text: question }])
    setInput('')
    setError('')
    setSending(true)

    try {
      const response = await fetch(`${apiUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question, history, analysis })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'The advisor could not answer')
      }

      setMessages((current) => [...current, { role: 'assistant', text: data.reply }])
    } catch (err) {
      setError(err.message)
      // Gives the question back so the user can try again
      setMessages(history)
      setInput(question)
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send(input)
    }
  }

  return (
    <section className="advisor">
      <div className="advisor-header">
        <span className="advisor-icon">✦</span>
        <div>
          <h2>AI Career Advisor</h2>
          <p>Ask anything about your results. Answers are based on your own skills and gaps.</p>
        </div>
      </div>

      <div className="advisor-log" ref={logRef}>
        {messages.length === 0 && (
          <div className="advisor-suggestions">
            {SUGGESTIONS.map((suggestion) => (
              <button key={suggestion} onClick={() => send(suggestion)} disabled={sending}>
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {messages.map((message, index) => (
          <div className={`advisor-message ${message.role}`} key={index}>
            {message.text}
          </div>
        ))}

        {sending && <div className="advisor-message assistant typing">Thinking…</div>}
      </div>

      {error && <p className="advisor-error">{error}</p>}

      <div className="advisor-input">
        <textarea
          rows={1}
          placeholder="Ask about your career path..."
          value={input}
          maxLength={1000}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={sending}
        />
        <button className="primary-button" onClick={() => send(input)} disabled={sending || !input.trim()}>
          Send
        </button>
      </div>
    </section>
  )
}

export default AdvisorChat
