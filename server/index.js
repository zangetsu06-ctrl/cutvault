import express from 'express';
import cors from 'cors';
import crypto from 'crypto';

const app = express();
app.use(cors());
app.use(express.json());

// ---------- In-memory stores ----------
const users = [];
const sessions = {}; // token -> userId

let assets = [
  { id: crypto.randomUUID(), title: 'Drone Sunset', category: 'B-Roll', duration: 42, fileSize: 180, createdAt: new Date().toISOString(), userId: null },
  { id: crypto.randomUUID(), title: 'Lo-fi Loop 01', category: 'Music', duration: 120, fileSize: 8, createdAt: new Date().toISOString(), userId: null },
  { id: crypto.randomUUID(), title: 'Whoosh SFX', category: 'SFX', duration: 2, fileSize: 1, createdAt: new Date().toISOString(), userId: null },
];

const ok = (res, data) => res.json(data);
const fail = (res, code, error, fields) => res.status(code).json({ error, ...(fields && { fields }) });

// ---------- Auth ----------
function makeToken() { return crypto.randomBytes(24).toString('hex'); }

function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  const userId = token && sessions[token];
  if (!userId) return fail(res, 401, 'Not authenticated.');
  req.userId = userId;
  next();
}

app.post('/api/auth/signup', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return fail(res, 400, 'Validation failed.', { email: !email ? 'Required' : undefined, password: !password ? 'Required' : undefined });
  if (users.find(u => u.email === email)) return fail(res, 400, 'Email already registered.');
  const user = { id: crypto.randomUUID(), email, password, subscribed: false };
  users.push(user);
  const token = makeToken();
  sessions[token] = user.id;
  ok(res, { token, user: { id: user.id, email: user.email, subscribed: user.subscribed } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) return fail(res, 401, 'Invalid email or password.');
  const token = makeToken();
  sessions[token] = user.id;
  ok(res, { token, user: { id: user.id, email: user.email, subscribed: user.subscribed } });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  const user = users.find(u => u.id === req.userId);
  ok(res, { user: { id: user.id, email: user.email, subscribed: user.subscribed } });
});

// ---------- Assets (CRUD) ----------
app.get('/api/assets', (req, res) => {
  const { search, category } = req.query;
  let list = assets;
  if (search) list = list.filter(a => a.title.toLowerCase().includes(String(search).toLowerCase()));
  if (category) list = list.filter(a => a.category === category);
  ok(res, { assets: list });
});

app.post('/api/assets', authRequired, (req, res) => {
  const { title, category, duration, fileSize } = req.body || {};
  const fields = {};
  if (!title || title.length < 2) fields.title = 'Title must be 2+ chars.';
  if (!category) fields.category = 'Category is required.';
  if (duration == null || duration < 0) fields.duration = 'Duration must be ≥ 0.';
  if (fileSize == null || fileSize < 0) fields.fileSize = 'File size must be ≥ 0.';
  if (Object.keys(fields).length) return fail(res, 400, 'Validation failed.', fields);

  const asset = { id: crypto.randomUUID(), title, category, duration: Number(duration), fileSize: Number(fileSize), createdAt: new Date().toISOString(), userId: req.userId };
  assets.unshift(asset);
  ok(res, { asset });
});

app.patch('/api/assets/:id', authRequired, (req, res) => {
  const a = assets.find(x => x.id === req.params.id);
  if (!a) return fail(res, 404, 'Asset not found.');
  Object.assign(a, req.body);
  ok(res, { asset: a });
});

app.delete('/api/assets/:id', authRequired, (req, res) => {
  const i = assets.findIndex(x => x.id === req.params.id);
  if (i === -1) return fail(res, 404, 'Asset not found.');
  assets.splice(i, 1);
  ok(res, { ok: true });
});

// ---------- Stripe placeholder (fill in Monday) ----------
app.post('/api/checkout', authRequired, (req, res) => {
  const user = users.find(u => u.id === req.userId);
  user.subscribed = true;
  ok(res, { url: '/?subscribed=1' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Cut Vault API listening on http://localhost:${PORT}`));