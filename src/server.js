require('dotenv').config();
const path = require('path');
const express = require('express');
const webhookRoutes = require('./routes/webhook');
const apiRoutes = require('./routes/api');

const app = express();

// WhatsApp sends message data as JSON — this lets Express understand it.
app.use(express.json());

// A simple health check so you (or a hosting service) can confirm
// the server is actually running, just by visiting the URL.
app.get('/', (req, res) => {
  res.send("Laura's Waakye bot server is running.");
});

app.use('/', webhookRoutes);
app.use('/', apiRoutes);

// Serves the built dashboard (the React app) once you've run
// `npm run build` inside the dashboard/ folder — see its own README.
app.use('/dashboard', express.static(path.join(__dirname, '..', 'dashboard', 'dist')));
app.get('/dashboard/*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'dashboard', 'dist', 'index.html'));
});

// Safety net: if anything in a route throws, answer with a clean
// error instead of letting the whole server go down.
app.use((err, req, res, next) => {
  console.error('Request failed:', err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Same idea for anything that slips through elsewhere: log it and
// keep running, rather than crash in the middle of the lunch rush.
process.on('unhandledRejection', (reason) => console.error('Unhandled promise rejection:', reason));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
