require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { WebSocketServer } = require('ws');

const app = express();
app.use(cors());            // needed for Flutter web in Chrome
app.use(express.json());

const SECRET = process.env.JWT_SECRET;
const sign = (email) => jwt.sign({ email }, SECRET, { expiresIn: '7d' });

// ---------- in-memory stores (replace with a database later) ----------
const users = new Map([
  ['demo@toksign.app', { hash: bcrypt.hashSync('demo1234', 10) }],
]);
const otps = new Map();     // email -> { code, expires }
const feedback = [];

// ---------- auth middleware ----------
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}

// ---------- AUTH ----------
app.post('/v1/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = users.get(email);
  if (!user || !bcrypt.compareSync(password || '', user.hash)) {
    return res.status(401).json({ error: 'invalid credentials' });
  }
  res.json({ token: sign(email) });
});

app.post('/v1/auth/otp/request', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email required' });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otps.set(email, { code, expires: Date.now() + 5 * 60 * 1000, tries: 0 });
  console.log(`OTP for ${email}: ${code}`);   // replace with real email/SMS sending
  res.json({ sent: true });
});

app.post('/v1/auth/otp/verify', (req, res) => {
  const { email, code } = req.body || {};
  const rec = otps.get(email);
  if (!rec || Date.now() > rec.expires || rec.tries >= 5) {
    return res.status(400).json({ error: 'code expired or too many attempts' });
  }
  rec.tries++;
  if (rec.code !== String(code)) return res.status(400).json({ error: 'wrong code' });
  otps.delete(email);
  if (!users.has(email)) users.set(email, { hash: null });
  res.json({ token: sign(email) });
});

// ---------- TEXT TO SIGN ----------
const clips = {            // word -> clip ID (must exist in your app's vocabulary)
  hello: 'clip_hello', thanks: 'clip_thanks', help: 'clip_help',
  'thank you': 'clip_thanks', 'good morning': 'clip_good_morning',
};

app.post('/v1/translate/text-to-sign', auth, (req, res) => {
  let text = String(req.body?.text || '').toLowerCase().replace(/[^\w\s]/g, '').trim();
  const sequence = [], unknown = [];
  const words = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; ) {
    const two = words.slice(i, i + 2).join(' ');   // multi-word phrases first
    if (clips[two]) { sequence.push(clips[two]); i += 2; }
    else if (clips[words[i]]) { sequence.push(clips[words[i]]); i++; }
    else { unknown.push(words[i]); i++; }
  }
  res.json({ clips: sequence, unknown });
});

// ---------- FEEDBACK ----------
app.post('/v1/feedback', auth, (req, res) => {
  feedback.push({ user: req.user.email, ...req.body, at: new Date() });
  res.status(201).json({ saved: true });
});

// ---------- STT WEBSOCKET ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/v1/stt/stream' });

wss.on('connection', (ws, req) => {
  const token = new URL(req.url, 'http://x').searchParams.get('token');
  try { jwt.verify(token, SECRET); } catch { return ws.close(4401, 'unauthorized'); }

  ws.on('message', (chunk) => {
    // TODO: forward audio chunks to your real STT engine here
    ws.send(JSON.stringify({ type: 'partial', text: '(stt not connected yet)' }));
  });
});

server.listen(process.env.PORT || 3000, () =>
  console.log(`API running on http://localhost:${process.env.PORT || 3000}`));