import { useEffect, useRef, useState } from 'react'
import { Routes, Route, Navigate, Link } from 'react-router-dom'
import { supabase } from './supabase'
import ItemCard from './ItemCard'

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

const primaryButton = {
  padding: '8px 16px',
  borderRadius: 6,
  border: 'none',
  cursor: 'pointer',
  background: '#0f766e',
  color: 'white',
}

const CATEGORIES = ['wallet', 'phone', 'bottle', 'ID card', 'keys', 'bag', 'umbrella', 'notebook', 'other']

function today() {
  return new Date().toISOString().slice(0, 10)
}

// Always use the newest ticket
async function freshToken() {
  const { data } = await supabase.auth.getSession()
  return data.session ? data.session.access_token : null
}

function friendly(message) {
  return message === 'Failed to fetch' ? 'Could not reach the kitchen. Is the server open?' : message
}

function Loading() {
  return <p style={{ textAlign: 'center', marginTop: 60 }}>Loading...</p>
}

function Logo() {
  return (
    <div style={{ textAlign: 'center', margin: '32px 0 20px' }}>
      <h1 style={{ fontSize: 24, margin: 0 }}>Campus lost and found</h1>
      <p style={{ color: '#64748b', margin: '4px 0 0' }}>Find what you lost, return what you found</p>
    </div>
  )
}

// ---------- Sign in page ----------
function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function signIn() {
    if (!email.trim() || !password) {
      setError('Please type your email and password')
      return
    }
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError('Wrong email or password')
    setBusy(false)
  }

  return (
    <div style={{ maxWidth: 360, margin: '0 auto', padding: 16 }}>
      <Logo />
      <div style={card}>
        <strong>Sign in</strong>
        <div style={{ marginTop: 8 }}>
          <input style={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input style={input} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p style={{ color: '#b91c1c', margin: '0 0 8px' }}>{error}</p>}
          <button style={{ ...primaryButton, width: '100%' }} onClick={signIn} disabled={busy}>
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </div>
      <p style={{ textAlign: 'center', fontSize: 14 }}>
        New here? <Link to="/signup">Create account</Link>
      </p>
    </div>
  )
}

// ---------- Create account page ----------
function SignUpPage({ onSaved, setSigningUp }) {
  const [fullName, setFullName] = useState('')
  const [regNo, setRegNo] = useState('')
  const [department, setDepartment] = useState('IT')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError('')
    setNotice('')

    if (!fullName.trim()) return setError('Please type your full name')
    if (!/^[A-Za-z0-9]{6,15}$/.test(regNo.trim())) return setError('Register number should be 6 to 15 letters or numbers, like 22IT1001')
    if (!email.includes('@')) return setError('Please type a valid email')
    if (password.length < 8) return setError('Password needs at least 8 characters')

    setBusy(true)
    setSigningUp(true)

    const { data, error: upError } = await supabase.auth.signUp({ email: email.trim(), password })

    if (upError) {
      setError(upError.message)
    } else if (!data.session) {
      setNotice('Account created. Please confirm your email, then sign in.')
    } else {
      const { error: insError } = await supabase.from('profiles').insert({
        id: data.user.id,
        full_name: fullName.trim(),
        department,
        register_number: regNo.trim().toUpperCase(),
      })

      if (insError) {
        await supabase.auth.signOut()
        setError(
          (insError.code === '23505' ? 'That register number is already used. ' : insError.message + '. ') +
            'Your login was created, so sign in and finish your details.'
        )
      } else {
        await onSaved(data.session)
      }
    }

    setSigningUp(false)
    setBusy(false)
  }

  return (
    <div style={{ maxWidth: 360, margin: '0 auto', padding: 16 }}>
      <Logo />
      <div style={card}>
        <strong>Create account</strong>
        <div style={{ marginTop: 8 }}>
          <input style={input} placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <input style={input} placeholder="Register number" value={regNo} onChange={(e) => setRegNo(e.target.value)} />
          <select style={input} value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option>IT</option>
            <option>CSE</option>
            <option>ECE</option>
            <option>Mechanical</option>
          </select>
          <input style={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input style={input} type="password" placeholder="Password (8 or more characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p style={{ color: '#b91c1c', margin: '0 0 8px' }}>{error}</p>}
          {notice && <p style={{ color: '#166534', margin: '0 0 8px' }}>{notice}</p>}
          <button style={{ ...primaryButton, width: '100%' }} onClick={submit} disabled={busy}>
            {busy ? 'Creating...' : 'Create account'}
          </button>
        </div>
      </div>
      <p style={{ textAlign: 'center', fontSize: 14 }}>
        Have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  )
}

// ---------- Finish details (safety net if a profile is missing) ----------
function CompleteProfile({ session, onSaved }) {
  const [fullName, setFullName] = useState('')
  const [regNo, setRegNo] = useState('')
  const [department, setDepartment] = useState('IT')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setError('')
    if (!fullName.trim()) return setError('Please type your full name')
    if (!/^[A-Za-z0-9]{6,15}$/.test(regNo.trim())) return setError('Register number should be 6 to 15 letters or numbers')

    setBusy(true)
    const { error } = await supabase.from('profiles').insert({
      id: session.user.id,
      full_name: fullName.trim(),
      department,
      register_number: regNo.trim().toUpperCase(),
    })
    if (error) {
      setError(error.code === '23505' ? 'That register number is already used. Check it, or ask the security desk.' : error.message)
    } else {
      await onSaved(session)
    }
    setBusy(false)
  }

  return (
    <div style={card}>
      <strong>Finish your details</strong>
      <div style={{ marginTop: 8 }}>
        <input style={input} placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <input style={input} placeholder="Register number" value={regNo} onChange={(e) => setRegNo(e.target.value)} />
        <select style={input} value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option>IT</option>
          <option>CSE</option>
          <option>ECE</option>
          <option>Mechanical</option>
        </select>
        {error && <p style={{ color: '#b91c1c', margin: '0 0 8px' }}>{error}</p>}
        <button style={primaryButton} onClick={save} disabled={busy}>
          {busy ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  )
}

// ---------- Report an item ----------
function ReportForm({ onPosted }) {
  const [type, setType] = useState('lost')
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('wallet')
  const [location, setLocation] = useState('')
  const [date, setDate] = useState(today())
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError('')
    setNotice('')

    if (!title.trim()) return setError('Please type the item name')
    if (!location.trim()) return setError('Please type where it was')
    if (!date) return setError('Please pick a date')

    setBusy(true)
    try {
      const token = await freshToken()
      if (!token) {
        setError('Your sign-in ended. Please sign in again.')
        setBusy(false)
        return
      }

      const res = await fetch(`${API}/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type,
          title: title.trim(),
          category,
          location: location.trim(),
          event_date: date,
          verification_question: type === 'found' && question.trim() ? question.trim() : undefined,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Something went wrong')
      } else {
        setNotice('Your item was added.')
        setTitle('')
        setLocation('')
        setQuestion('')
        setDate(today())
        onPosted()
      }
    } catch {
      setError('Could not reach the kitchen. Is the server open?')
    }
    setBusy(false)
  }

  return (
    <div style={card}>
      <strong>Report an item</strong>

      <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
        {[
          ['lost', 'I lost something'],
          ['found', 'I found something'],
        ].map(([value, label]) => (
          <button
            key={value}
            onClick={() => setType(value)}
            style={{
              flex: 1,
              padding: 8,
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              cursor: 'pointer',
              background: type === value ? '#0f766e' : 'white',
              color: type === value ? 'white' : '#1f2937',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <input style={input} placeholder="Item name, like Black wallet" value={title} onChange={(e) => setTitle(e.target.value)} />

      <select style={input} value={category} onChange={(e) => setCategory(e.target.value)}>
        {CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>

      <input style={input} placeholder="Where, like Library" value={location} onChange={(e) => setLocation(e.target.value)} />

      <input style={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />

      {type === 'found' && (
        <input
          style={input}
          placeholder="Secret question only the owner can answer (optional)"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
      )}

      {error && <p style={{ color: '#b91c1c', margin: '0 0 8px' }}>{error}</p>}
      {notice && <p style={{ color: '#166534', margin: '0 0 8px' }}>{notice}</p>}

      <button style={primaryButton} onClick={submit} disabled={busy}>
        {busy ? 'Adding...' : 'Add item'}
      </button>
    </div>
  )
}

// ---------- Home page (only after sign in) ----------
function HomePage({ session, profile, onProfileSaved }) {
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    setLoading(true)
    setError('')
    const url = filter === 'all' ? `${API}/items` : `${API}/items?type=${filter}`

    freshToken()
      .then((token) => fetch(url, { headers: { Authorization: `Bearer ${token}` } })) 
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Something went wrong')
        setItems(data)
      })
      .catch(() => setError('Could not reach the kitchen. Is the server open?'))
      .finally(() => setLoading(false))
  }, [filter, reload])

  const isAdmin = profile && profile !== 'none' && profile.role === 'admin'
  const canPost = profile && profile !== 'none' && (isAdmin || profile.approval_status === 'approved')

  let badge = 'Loading your profile...'
  let badgeBg = '#e2e8f0'
  let badgeColor = '#475569'

  if (profile === 'none') {
    badge = 'Details missing'
  } else if (profile) {
    if (isAdmin) {
      badge = 'Admin'
      badgeBg = '#dbeafe'
      badgeColor = '#1e40af'
    } else if (profile.approval_status === 'approved') {
      badge = 'Approved student'
      badgeBg = '#dcfce7'
      badgeColor = '#166534'
    } else if (profile.approval_status === 'rejected') {
      badge = 'Not approved'
      badgeBg = '#fee2e2'
      badgeColor = '#991b1b'
    } else {
      badge = 'Waiting for approval'
      badgeBg = '#fef3c7'
      badgeColor = '#92400e'
    }
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ fontSize: 22, margin: 0 }}>Campus lost and found</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {isAdmin && (
            <Link to="/admin" style={{ ...primaryButton, textDecoration: 'none', background: '#1e40af' }}>
              Admin
            </Link>
          )}
          <button onClick={() => supabase.auth.signOut()} style={{ ...primaryButton, background: '#64748b' }}>
            Sign out
          </button>
        </div>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14 }}>
          Signed in as {session.user.email}
          {profile && profile !== 'none' ? ` · ${profile.full_name}` : ''}
        </div>
        <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 8, background: badgeBg, color: badgeColor }}>
          {badge}
        </span>
      </div>

      {profile === 'none' && <CompleteProfile session={session} onSaved={onProfileSaved} />}

      {canPost && <ReportForm onPosted={() => setReload((n) => n + 1)} />}

      {profile && profile !== 'none' && !canPost && (
        <div style={{ ...card, background: '#fffbeb' }}>
          <p style={{ fontSize: 14, color: '#92400e', margin: 0 }}>
            {profile.approval_status === 'rejected'
              ? 'The security desk did not approve this account, so you cannot report items. Please talk to the security desk.'
              : 'You can look at items now. Reporting an item opens after the security desk approves you.'}
          </p>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {['all', 'lost', 'found'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: '6px 14px',
              borderRadius: 16,
              border: '1px solid #cbd5e1',
              cursor: 'pointer',
              background: filter === f ? '#0f766e' : 'white',
              color: filter === f ? 'white' : '#1f2937',
            }}
          >
            {f === 'all' ? 'All' : f === 'lost' ? 'Lost' : 'Found'}
          </button>
        ))}
      </div>

      {loading && <p>Loading...</p>}
      {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
      {!loading && !error && items.length === 0 && <p>No items here yet.</p>}

      {items.map((item) => (
        <ItemCard key={item.id} item={item} session={session} profile={profile} onChanged={() => setReload((n) => n + 1)} />
      ))}
      {[].map((item) => (
        <div key={item.id} style={card}>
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
        </div>
      ))}
    </div>
  )
}

// ---------- Admin page: the security desk ----------
function AdminPage() {
  const [status, setStatus] = useState('pending')
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')
      try {
        const token = await freshToken()
        if (!token) throw new Error('Your sign-in ended. Please sign in again.')

        const res = await fetch(`${API}/admin/students?status=${status}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Something went wrong')
        if (!cancelled) setStudents(data)
      } catch (e) {
        if (!cancelled) setError(friendly(e.message))
      }
      if (!cancelled) setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [status, reload])

  async function decide(id, newStatus) {
    setBusyId(id)
    setError('')
    try {
      const token = await freshToken()
      if (!token) throw new Error('Your sign-in ended. Please sign in again.')

      const res = await fetch(`${API}/admin/students/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Something went wrong')
      setReload((n) => n + 1)
    } catch (e) {
      setError(friendly(e.message))
    }
    setBusyId(null)
  }

  const tabs = [
    ['pending', 'Waiting'],
    ['approved', 'Approved'],
    ['rejected', 'Rejected'],
  ]

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ fontSize: 22, margin: 0 }}>Security desk</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Link to="/" style={{ ...primaryButton, textDecoration: 'none' }}>
            Back to home
          </Link>
          <button onClick={() => supabase.auth.signOut()} style={{ ...primaryButton, background: '#64748b' }}>
            Sign out
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {tabs.map(([value, label]) => (
          <button
            key={value}
            onClick={() => setStatus(value)}
            style={{
              padding: '6px 14px',
              borderRadius: 16,
              border: '1px solid #cbd5e1',
              cursor: 'pointer',
              background: status === value ? '#0f766e' : 'white',
              color: status === value ? 'white' : '#1f2937',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p>Loading...</p>}
      {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
      {!loading && !error && students.length === 0 && <p>No students here.</p>}

      {students.map((s) => (
        <div key={s.id} style={card}>
          <strong>{s.full_name}</strong>
          <div style={{ fontSize: 14, color: '#475569', marginTop: 4 }}>
            {s.register_number} · {s.department}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            {s.approval_status !== 'approved' && (
              <button style={primaryButton} disabled={busyId === s.id} onClick={() => decide(s.id, 'approved')}>
                Approve
              </button>
            )}
            {s.approval_status !== 'rejected' && (
              <button
                style={{ ...primaryButton, background: '#b91c1c' }}
                disabled={busyId === s.id}
                onClick={() => decide(s.id, 'rejected')}
              >
                Reject
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// ---------- The whole app ----------
export default function App() {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [profile, setProfile] = useState(null)
  const [signingUp, setSigningUp] = useState(false)
  const reqId = useRef(0)

  // Ask the kitchen "who am I?"
  function loadProfile(sess) {
    const mine = ++reqId.current

    if (!sess) {
      setProfile(null)
      return Promise.resolve()
    }

    setProfile(null)
    return fetch(`${API}/me`, { headers: { Authorization: `Bearer ${sess.access_token}` } })
      .then(async (res) => {
        if (mine !== reqId.current) return
        if (res.status === 404) return setProfile('none')
        const data = await res.json()
        if (mine !== reqId.current) return
        if (!res.ok) throw new Error(data.error)
        setProfile(data)
      })
      .catch(() => {
        if (mine === reqId.current) setProfile('none')
      })
  }

  // Remember who is signed in
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (session !== undefined) loadProfile(session)
  }, [session?.access_token])

  return (
    <Routes>
      <Route
        path="/login"
        element={session === undefined ? <Loading /> : session ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/signup"
        element={
          session === undefined ? (
            <Loading />
          ) : session && !signingUp ? (
            <Navigate to="/" replace />
          ) : (
            <SignUpPage onSaved={loadProfile} setSigningUp={setSigningUp} />
          )
        }
      />
      <Route
        path="/admin"
        element={
          session === undefined ? (
            <Loading />
          ) : !session ? (
            <Navigate to="/login" replace />
          ) : profile === null ? (
            <Loading />
          ) : profile !== 'none' && profile.role === 'admin' ? (
            <AdminPage />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />
      <Route
        path="/"
        element={
          session === undefined ? (
            <Loading />
          ) : !session ? (
            <Navigate to="/login" replace />
          ) : (
            <HomePage session={session} profile={profile} onProfileSaved={loadProfile} />
          )
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}