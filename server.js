
const express = require('express');
const supabase = require('./supabaseClient');
const app = express();

app.get('/', (req, res) => {
  res.send('Hello! My Lost and Found server is awake.');
});

app.get('/items', async (req, res) => {
  const { data, error } = await supabase.from('items').select('*');

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json(data);
});

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});