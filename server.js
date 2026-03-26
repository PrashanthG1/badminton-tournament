const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure required directories exist
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DATA_DIR = path.join(__dirname, 'data');
const PLAYERS_FILE = path.join(DATA_DIR, 'players.json');

if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(PLAYERS_FILE)) fs.writeFileSync(PLAYERS_FILE, JSON.stringify({}));

// Multer config — store images with original extension
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  }
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// Helpers
function loadPlayers() {
  try {
    return JSON.parse(fs.readFileSync(PLAYERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function savePlayers(players) {
  fs.writeFileSync(PLAYERS_FILE, JSON.stringify(players, null, 2));
}

// GET /api/players — all registered players (with a name)
app.get('/api/players', (req, res) => {
  const players = loadPlayers();
  const list = Object.values(players)
    .filter(p => p.name && p.name.trim())
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  res.json(list);
});

// GET /api/players/find/:phone — look up profile by phone (for new-device recovery)
app.get('/api/players/find/:phone', (req, res) => {
  const players = loadPlayers();
  const player = players[req.params.phone];
  if (!player) return res.status(404).json({ error: 'No profile found for that number' });
  res.json(player);
});

// GET /api/players/:id — single player profile
app.get('/api/players/:id', (req, res) => {
  const players = loadPlayers();
  const player = players[req.params.id];
  if (!player) return res.json(null);
  res.json(player);
});

// POST /api/players/:id — create or update profile (text fields only)
app.post('/api/players/:id', (req, res) => {
  const { name, phone, bio, location } = req.body;
  const players = loadPlayers();

  const existing = players[req.params.id] || {
    id: req.params.id,
    createdAt: new Date().toISOString(),
    photo: null
  };

  players[req.params.id] = {
    ...existing,
    name: (name || '').trim(),
    phone: (phone || '').trim(),
    bio: (bio || '').trim(),
    location: (location || '').trim(),
    updatedAt: new Date().toISOString()
  };

  savePlayers(players);
  res.json(players[req.params.id]);
});

// POST /api/players/:id/photo — upload profile photo
app.post('/api/players/:id/photo', upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const players = loadPlayers();
  const existing = players[req.params.id] || {
    id: req.params.id,
    createdAt: new Date().toISOString()
  };

  // Delete old photo file if it exists
  if (existing.photo) {
    const oldFile = path.join(UPLOADS_DIR, path.basename(existing.photo));
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
  }

  players[req.params.id] = {
    ...existing,
    photo: `/uploads/${req.file.filename}`,
    updatedAt: new Date().toISOString()
  };

  savePlayers(players);
  res.json({ photo: players[req.params.id].photo });
});

// Handle multer errors
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err.message === 'Only image files are allowed') {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});

app.listen(PORT, () => {
  console.log(`Badminton League Portal running at http://localhost:${PORT}`);
});
