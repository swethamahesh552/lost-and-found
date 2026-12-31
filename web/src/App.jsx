import { useEffect, useState } from 'react'

const API = 'http://localhost:3000'

export default function App() {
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

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}>
      <h1 style={{ fontSize: 24 }}>Campus lost and found</h1>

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
        <div
          key={item.id}
          style={{
            background: 'white',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            padding: 12,
            marginBottom: 10,
          }}
        >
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