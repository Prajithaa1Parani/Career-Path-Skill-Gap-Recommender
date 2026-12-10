import { useEffect, useState } from 'react'
import { deleteAnalysis, getResumeUrl, listAnalyses } from './history'

function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  })
}

function describe(entry) {
  if (entry.source === 'pdf') return entry.file_name || 'Resume (PDF)'
  const text = entry.input_text || ''
  return text.length > 70 ? `${text.slice(0, 70)}…` : text
}

// SAVED HISTORY PANEL
// Lists the signed-in user's past analyses, newest first
function HistoryPanel({ onOpen, onClose, refreshKey }) {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let active = true

    listAnalyses()
      .then((data) => active && setEntries(data))
      .catch(() => active && setError('Could not load your history. Please try again.'))

    return () => { active = false }
  }, [refreshKey])

  async function viewResume(entry) {
    // Opened before the await so the browser does not block the new tab
    const tab = window.open('', '_blank')
    setBusyId(entry.id)

    try {
      const url = await getResumeUrl(entry)
      if (tab) tab.location = url
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      if (tab) tab.close()
      setError('Could not open that resume.')
    } finally {
      setBusyId(null)
    }
  }

  async function remove(entry) {
    if (!window.confirm('Delete this analysis and its chat? This cannot be undone.')) return

    setBusyId(entry.id)
    setError('')

    try {
      await deleteAnalysis(entry)
      setEntries((current) => current.filter((item) => item.id !== entry.id))
    } catch {
      setError('Could not delete that analysis.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="history">
      <div className="history-header">
        <div>
          <h2>Your history</h2>
          <p>Every analysis you run while signed in is saved here.</p>
        </div>
        <button className="ghost-button" onClick={onClose}>Close</button>
      </div>

      {error && <p className="error-message">{error}</p>}

      {entries === null && !error && <p className="history-empty">Loading…</p>}

      {entries?.length === 0 && (
        <p className="history-empty">
          Nothing saved yet. Run an analysis and it will appear here.
        </p>
      )}

      <ul className="history-list">
        {entries?.map((entry) => {
          const best = entry.result?.recommendations?.[0]

          return (
            <li className="history-item" key={entry.id}>
              <div className="history-info">
                <span className={`history-source ${entry.source}`}>
                  {entry.source === 'pdf' ? 'PDF' : 'Text'}
                </span>
                <div>
                  <strong>{describe(entry)}</strong>
                  <span>
                    {formatDate(entry.created_at)}
                    {best && ` · ${best.role} ${Math.round(best.match_percentage)}%`}
                  </span>
                </div>
              </div>

              <div className="history-actions">
                <button onClick={() => onOpen(entry)} disabled={busyId === entry.id}>Open</button>
                {entry.resume_pieces > 0 && (
                  <button onClick={() => viewResume(entry)} disabled={busyId === entry.id}>View PDF</button>
                )}
                <button className="danger" onClick={() => remove(entry)} disabled={busyId === entry.id}>
                  Delete
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default HistoryPanel
