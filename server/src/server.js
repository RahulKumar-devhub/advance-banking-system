require('dotenv').config();
const mongoose = require('mongoose');
const { createApp } = require('./app');
const { seed } = require('./seed');

const PORT = process.env.PORT || 5000;
async function start() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required (see .env.example)');
  await mongoose.connect(process.env.MONGODB_URI);
  await seed(false); // demo accounts hamesha ready: Rahul 501002345678/1234, Priya 501098765432/4321
  createApp().listen(PORT, () => console.log('Advance Banking API listening on', PORT));
}
start().catch((e) => { console.error(e.message); process.exit(1); });
