const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const supabase = require('./supabaseClient');
const app = express();

app.use(express.json());

// A pantry helper that carries the person's own ticket
function clientFor(token) {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
}

// The guard at the door: checks the login ticket
async function requireLogin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'please log in first' });
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: 'login ticket is not valid' });
  }

  req.user = data.user;
  req.db = clientFor(token);
  next();
}

// Front door
app.get('/', (req, res) => {
  res.send('Hello! My Lost and Found server is awake.');
});

// All items, with optional filters: /items?type=lost&category=bottle
app.get('/items', async (req, res) => {
  const { type, category } = req.query;

  if (type && type !== 'lost' && type !== 'found') {
    return res.status(400).json({ error: 'type must be lost or found' });
  }

  let query = supabase.from('items').select('*');
  if (type) query = query.eq('type', type);
  if (category) query = query.eq('category', category);

  const { data, error } = await query;

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json(data);
});

// One item by its number: /items/1
app.get('/items/:id', async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id must be a number' });
  }

  const { data, error } = await supabase
    .from('items')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data) {
    return res.status(404).json({ error: 'item not found' });
  }

  res.json(data);
});

// Add a new item (logged-in people only)
app.post('/items', requireLogin, async (req, res) => {
  const { type, title, category, location, event_date } = req.body || {};

  if (type !== 'lost' && type !== 'found') {
    return res.status(400).json({ error: 'type must be lost or found' });
  }

  if (!title || !category || !location || !event_date) {
    return res.status(400).json({ error: 'title, category, location and event_date are needed' });
  }

  const { data, error } = await req.db
    .from('items')
    .insert({ user_id: req.user.id, type, title, category, location, event_date })
    .select()
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.status(201).json(data);
});

// Change an item's status (only its owner can)
app.patch('/items/:id/status', requireLogin, async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  const allowed = ['open', 'matched', 'claimed', 'returned'];

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id must be a number' });
  }

  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'status must be open, matched, claimed or returned' });
  }

  const { data, error } = await req.db
    .from('items')
    .update({ status })
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data) {
    return res.status(404).json({ error: 'item not found, or it is not yours' });
  }

  res.json(data);
});

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});