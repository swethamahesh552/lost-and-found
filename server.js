const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const supabase = require('./supabaseClient');
const app = express();

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A pantry helper that carries the person's own ticket
function clientFor(token) {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
}

// Guard 1: checks the login ticket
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

// Looks up the logged-in person's own profile
async function loadProfile(req) {
  return req.db
    .from('profiles')
    .select('id, role, approval_status')
    .eq('id', req.user.id)
    .maybeSingle();
}

// Guard 2: only approved students may continue
async function requireVerified(req, res, next) {
  const { data, error } = await loadProfile(req);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data) {
    return res.status(403).json({ error: 'please finish sign-up first (no profile yet)' });
  }

  if (data.approval_status !== 'approved') {
    return res.status(403).json({ error: 'your account is waiting for approval' });
  }

  req.profile = data;
  next();
}

// Guard 3: only the security desk (admin) may continue
async function requireAdmin(req, res, next) {
  const { data, error } = await loadProfile(req);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data || data.role !== 'admin' || data.approval_status !== 'approved') {
    return res.status(403).json({ error: 'admins only' });
  }

  req.profile = data;
  next();
}

// Front door
app.get('/', (req, res) => {
  res.send('Hello! My Lost and Found server is awake.');
});

// My own profile
app.get('/me', requireLogin, async (req, res) => {
  const { data, error } = await req.db
    .from('profiles')
    .select('*')
    .eq('id', req.user.id)
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data) {
    return res.status(404).json({ error: 'no profile yet' });
  }

  res.json(data);
});

// Admin: list students by status (default: pending)
app.get('/admin/students', requireLogin, requireAdmin, async (req, res) => {
  const status = req.query.status || 'pending';

  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'status must be pending, approved or rejected' });
  }

  const { data, error } = await req.db
    .from('profiles')
    .select('id, full_name, department, register_number, approval_status')
    .eq('role', 'student')
    .eq('approval_status', status);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json(data);
});

// Admin: approve or reject a student
app.patch('/admin/students/:id', requireLogin, requireAdmin, async (req, res) => {
  const id = req.params.id;
  const { status } = req.body || {};

  if (!UUID.test(id)) {
    return res.status(400).json({ error: 'id must be a student id' });
  }

  if (status !== 'approved' && status !== 'rejected') {
    return res.status(400).json({ error: 'status must be approved or rejected' });
  }

  const { data, error } = await req.db
    .from('profiles')
    .update({ approval_status: status })
    .eq('id', id)
    .eq('role', 'student')
    .select('id, full_name, register_number, approval_status')
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  if (!data) {
    return res.status(404).json({ error: 'student not found' });
  }

  res.json(data);
});

// All items, with optional filters: /items?type=lost&category=bottle
app.get('/items', requireLogin, async (req, res) => {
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
app.get('/items/:id', requireLogin, async (req, res) => {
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

// Add a new item (approved students only)
app.post('/items', requireLogin, requireVerified, async (req, res) => {
  const { type, title, category, location, event_date, verification_question } = req.body || {};

  if (type !== 'lost' && type !== 'found') {
    return res.status(400).json({ error: 'type must be lost or found' });
  }

  if (!title || !category || !location || !event_date) {
    return res.status(400).json({ error: 'title, category, location and event_date are needed' });
  }

  const { data, error } = await req.db
    .from('items')
    .insert({
      user_id: req.user.id,
      type,
      title,
      category,
      location,
      event_date,
      verification_question: verification_question || null
    })
    .select()
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.status(201).json(data);
});

// Change an item's status (approved owner only)
app.patch('/items/:id/status', requireLogin, requireVerified, async (req, res) => {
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

// Say "that's mine!" (approved students only)
app.post('/items/:id/claims', requireLogin, requireVerified, async (req, res) => {
  const id = Number(req.params.id);
  const { answer } = req.body || {};

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id must be a number' });
  }

  if (!answer || !String(answer).trim()) {
    return res.status(400).json({ error: 'please write an answer' });
  }

  const { data: item, error: itemError } = await supabase
    .from('items')
    .select('id, user_id, status')
    .eq('id', id)
    .maybeSingle();

  if (itemError) {
    return res.status(500).json({ error: itemError.message });
  }

  if (!item) {
    return res.status(404).json({ error: 'item not found' });
  }

  if (item.user_id === req.user.id) {
    return res.status(400).json({ error: 'you cannot claim your own item' });
  }

  if (item.status === 'returned') {
    return res.status(400).json({ error: 'this item was already returned' });
  }

  const { data, error } = await req.db
    .from('claims')
    .insert({ item_id: id, claimant_id: req.user.id, answer: String(answer).trim() })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'you already claimed this item' });
    }
    return res.status(500).json({ error: error.message });
  }

  res.status(201).json(data);
});

// See the claims on an item (the item's owner sees all, a claimer sees only their own)
app.get('/items/:id/claims', requireLogin, async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id must be a number' });
  }

  const { data: item, error: itemError } = await supabase
    .from('items')
    .select('id')
    .eq('id', id)
    .maybeSingle();

  if (itemError) {
    return res.status(500).json({ error: itemError.message });
  }

  if (!item) {
    return res.status(404).json({ error: 'item not found' });
  }

  const { data, error } = await req.db
    .from('claims')
    .select('*')
    .eq('item_id', id);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json(data);
});

// The item's owner says yes or no to a claim (approved students only)
app.patch('/claims/:id', requireLogin, requireVerified, async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'id must be a number' });
  }

  if (status !== 'approved' && status !== 'rejected') {
    return res.status(400).json({ error: 'status must be approved or rejected' });
  }

  const { data: claim, error: claimError } = await req.db
    .from('claims')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (claimError) {
    return res.status(500).json({ error: claimError.message });
  }

  if (!claim) {
    return res.status(404).json({ error: 'claim not found' });
  }

  const { data: item, error: itemError } = await supabase
    .from('items')
    .select('id, user_id')
    .eq('id', claim.item_id)
    .maybeSingle();

  if (itemError) {
    return res.status(500).json({ error: itemError.message });
  }

  if (!item || item.user_id !== req.user.id) {
    return res.status(403).json({ error: 'only the item owner can decide' });
  }

  if (claim.status !== 'pending') {
    return res.status(409).json({ error: 'this claim was already decided' });
  }

  const { data: updated, error: updateError } = await req.db
    .from('claims')
    .update({ status })
    .eq('id', id)
    .select()
    .single();

  if (updateError) {
    return res.status(500).json({ error: updateError.message });
  }

  if (status === 'approved') {
    await req.db.from('items').update({ status: 'claimed' }).eq('id', item.id);
    await req.db
      .from('claims')
      .update({ status: 'rejected' })
      .eq('item_id', item.id)
      .eq('status', 'pending')
      .neq('id', id);
  }

  res.json(updated);
});

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});