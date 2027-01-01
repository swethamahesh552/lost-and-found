import { useState } from 'react'
import { supabase } from './supabase'

const API = 'http://localhost:3000'

const card = {
  background: 'white',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  padding: 12,
  marginBottom: 10,
}

const input = {
  width: '100%',
  boxSizing: 'border-box',
  padding: 8,
  marginBottom: 8,
  border: '1px solid #cbd5e1',
  borderRadius: 6,
}

const smallButton = {
  padding: '6px 12px',
  borderRadius: 6,
  border: 'none',
  cursor: 'pointer',
  background: '#0f766e',
  color: 'white',
  fontSize: 14,
}

async function freshToken() {
  const { data } = await supabase.auth.getSession()
  return data.session ? data.session.access_token : null
}

// Knock on the kitchen door with the newest ticket
async function callKitchen(method, path, body) {
  const token = await freshToken()
  if (!token) throw new Error('Your sign-in ended. Please sign in again.')

  let res
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Could not reach the kitchen. Is the server open?')
  }

  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Something went wrong')
  return data
}

function Chip({ status }) {
  const colors = {
    pending: ['#fef3c7', '#92400e'],
    approved: ['#dcfce7', '#166534'],
    rejected: ['#fee2e2', '#991b1b'],
  }
  const [bg, fg] = colors[status] || ['#e2e8f0', '#475569']
  return (
    <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 8, background: bg, color: fg }}>
      {status}
    </span>
  )
}

export default function ItemCard({ item, session, profile, onChanged }) {
  const [open, setOpen] = useState(false)
  const [claims, setClaims] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)

  const isOwner = item.user_id === session.user.id
  const approved =
    profile && profile !== 'none' && (profile.role === 'admin' || profile.approval_status === 'approved')
  const canClaim =
    !isOwner && approved && item.type === 'found' && item.status !== 'claimed' && item.status !== 'returned'

  async function loadClaims() {
    setLoading(true)
    setError('')
    try {
      setClaims(await callKitchen('GET', `/items/${item.id}/claims`))
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  function toggle() {
    const next = !open
    setOpen(next)
    if (next) {
      setNotice('')
      loadClaims()
    }
  }

  async function sendClaim() {
    setError('')
    setNotice('')
    if (!answer.trim()) return setError('Please write your answer')

    setBusy(true)
    try {
      await callKitchen('POST', `/items/${item.id}/claims`, { answer: answer.trim() })
      setAnswer('')
      setNotice('Your claim was sent. The finder will read it.')
      await loadClaims()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  async function decide(claimId, status) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await callKitchen('PATCH', `/claims/${claimId}`, { status })
      await loadClaims()
      onChanged()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  async function markReturned() {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await callKitchen('PATCH', `/items/${item.id}/status`, { status: 'returned' })
      onChanged()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  let reason = ''
  if (!canClaim && claims.length === 0) {
    if (item.type === 'lost') reason = 'This is a lost item. If you found it, please tell the security desk.'
    else if (!approved) reason = 'Only approved students can claim items.'
    else if (item.status === 'returned') reason = 'This item was already returned.'
    else reason = 'This item already has an approved owner.'
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <strong>{item.title}</strong>
        <span
          style={{
            fontSize: 12,
            padding: '2px 8px',
            borderRadius: 8,
            background: item.type === 'lost' ? '#fee2e2' : '#dcfce7',
            color: item.type === 'lost' ? '#991b1b' : '#166534',
          }}
        >
          {item.type === 'lost' ? 'Lost' : 'Found'}
        </span>
      </div>

      <div style={{ fontSize: 14, color: '#475569', marginTop: 4 }}>
        {item.category} · {item.location} · {item.event_date} · {item.status}
      </div>

      {item.type === 'found' && item.verification_question && (
        <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
          Question for the owner: {item.verification_question}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
        <button style={smallButton} onClick={toggle}>
          {open ? 'Close' : isOwner ? 'See claims' : canClaim ? "That's mine!" : 'Details'}
        </button>
        {isOwner && <span style={{ fontSize: 12, color: '#64748b' }}>This is your item</span>}
      </div>

      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0' }}>
          {loading && <p style={{ margin: 0 }}>Loading...</p>}
          {error && <p style={{ color: '#b91c1c', margin: '0 0 8px' }}>{error}</p>}
          {notice && <p style={{ color: '#166534', margin: '0 0 8px' }}>{notice}</p>}

          {isOwner ? (
            <div>
              {!loading && claims.length === 0 && (
                <p style={{ margin: '0 0 8px', fontSize: 14 }}>No one has claimed this yet.</p>
              )}

              {claims.map((c) => (
                <div
                  key={c.id}
                  style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: 8, marginBottom: 8 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 14 }}>Answer: {c.answer}</span>
                    <Chip status={c.status} />
                  </div>
                  {c.status === 'pending' && item.status !== 'returned' && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button style={smallButton} disabled={busy} onClick={() => decide(c.id, 'approved')}>
                        Approve
                      </button>
                      <button
                        style={{ ...smallButton, background: '#b91c1c' }}
                        disabled={busy}
                        onClick={() => decide(c.id, 'rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {item.status !== 'returned' ? (
                <button style={{ ...smallButton, background: '#1e40af' }} disabled={busy} onClick={markReturned}>
                  Mark as returned
                </button>
              ) : (
                <p style={{ margin: 0, fontSize: 14, color: '#166534' }}>This item was returned.</p>
              )}
            </div>
          ) : (
            <div>
              {claims.map((c) => (
                <div key={c.id} style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 14 }}>Your claim: {c.answer}</span>
                    <Chip status={c.status} />
                  </div>
                  {c.status === 'approved' && (
                    <p style={{ margin: '6px 0 0', fontSize: 14, color: '#166534' }}>
                      Approved! Please collect it from the security desk.
                    </p>
                  )}
                </div>
              ))}

              {!loading && claims.length === 0 && canClaim && (
                <div>
                  <p style={{ margin: '0 0 6px', fontSize: 14 }}>
                    {item.verification_question || 'Describe something only the owner would know.'}
                  </p>
                  <input
                    style={input}
                    placeholder="Your answer"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                  />
                  <button style={smallButton} disabled={busy} onClick={sendClaim}>
                    {busy ? 'Sending...' : 'Send claim'}
                  </button>
                </div>
              )}

              {!loading && reason && <p style={{ margin: 0, fontSize: 14, color: '#475569' }}>{reason}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}