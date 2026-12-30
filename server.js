const express = require('express');
const supabase = require('./supabaseClient');
const app = express();

app.get('/', (req, res) => {
  res.send('Hello! My Lost and Found server is awake.');
});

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

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});