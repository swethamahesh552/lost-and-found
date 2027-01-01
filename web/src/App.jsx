import { useEffect, useRef, useState } from 'react'
import { Routes, Route, Navigate, Link } from 'react-router-dom'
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

const primaryButton = {
  padding: '8px 16px',
  borderRadius: 6,
  border: 'none',
  cursor: 'pointer',
  background: '#0f766e',
  color: 'white',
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

// ---------- Home page (only after sign in) ----------
function HomePage({ session, profile, onProfileSaved }) {
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    const url = filter === 'all' ? `${API}/items` : `${API}/items?type=${filter}`

    fetch(url)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Something went wrong')
        setItems(data)
      })
      .catch(() => setError('Could not reach the kitchen. Is the server open?'))
      .finally(() => setLoading(false))
  }, [filter])

  let badge = 'Loading your profile...'
  let badgeBg = '#e2e8f0'
  let badgeColor = '#475569'

  if (profile === 'none') {
    badge = 'Details missing'
  } else if (profile) {
    if (profile.role === 'admin') {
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
        <button onClick={() => supabase.auth.signOut()} style={{ ...primaryButton, background: '#64748b' }}>
          Sign out
        </button>
      </div>

      <div style={card}>
        <div style={{ fontSize: 14 }}>
          Signed in as {session.user.email}
          {profile && profile !== 'none' ? ` · ${profile.full_name}` : ''}
        </div>
        <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 8, background: badgeBg, color: badgeColor }}>
          {badge}
        </span>
        {profile && profile !== 'none' && profile.approval_status === 'pending' && profile.role !== 'admin' && (
          <p style={{ fontSize: 13, color: '#92400e', margin: '8px 0 0' }}>
            You can look at items now. Posting and claiming open after the security desk approves you.
          </p>
        )}
      </div>

      {profile === 'none' && <CompleteProfile session={session} onSaved={onProfileSaved} />}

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
            {item.location} · {item.event_date} · {item.status}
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