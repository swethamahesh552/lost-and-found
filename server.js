const express = require('express');
const supabase = require('./supabaseClient');
const app = express();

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

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});