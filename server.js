const express = require('express');
const app = express();

app.get('/', (req, res) => {
  res.send('Hello! My Lost and Found server is awake.');
});

app.listen(3000, () => {
  console.log('Server running at http://localhost:3000');
});