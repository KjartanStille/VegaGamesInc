const express = require('express');
const fs = require('fs');
const path = require('path');
const bodyParser = require('body-parser');
const app = express();

app.use(express.static(__dirname)); // serve index.html
app.use(bodyParser.json());

// Load users from JSON
function loadUsers() {
    try {
        const data = fs.readFileSync('accounts.json', 'utf-8');
        if (!data.trim()) return []; // safety net: file exists but is empty
        return JSON.parse(data);
    } catch (err) {
        console.warn('Warning: could not read or parse accounts.json, resetting...', err.message);
        return [];
    }
}


// Save users to JSON
function saveUsers(users) {
    fs.writeFileSync('accounts.json', JSON.stringify(users, null, 2));
}

// Register endpoint
app.post('/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Missing username or password' });

    const users = loadUsers();
    if (users.some(u => u.password === password)) return res.status(400).json({ error: 'Password already used' });

    users.push({ username, password, highScore: 0 });
    saveUsers(users);
    res.json({ success: true });
});

// Login endpoint
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const users = loadUsers();
    const user = users.find(u => u.username === username && u.password === password);
    if (!user) return res.status(400).json({ error: 'Invalid username/password' });

    res.json({ success: true, highScore: user.highScore });
});

// Update high score
app.post('/update-score', (req, res) => {
    const { username, password, highScore } = req.body;
    const users = loadUsers();
    const idx = users.findIndex(u => u.username === username && u.password === password);
    if (idx < 0) return res.status(400).json({ error: 'User not found' });

    if (highScore > users[idx].highScore) {
        users[idx].highScore = highScore;
        saveUsers(users);
    }

    res.json({ success: true, highScore: users[idx].highScore });
});

// --- socket.io multiplayer additions ---
// Put this near the end of server.js (replace your app.listen line with this)
const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer(app);
const io = new Server(server);

// Simple in-memory game room (single room) implementation
const TICK_RATE = 30; // updates per second
const DELTA = 1 / TICK_RATE;
const ROOM = 'default';

// Game state stored in memory
const games = {
  [ROOM]: {
    players: {}, // socketId -> player state
    itId: null // socketId of player who is "it"
  }
};

// Helper to create new player object
function createPlayer(id, name) {
  return {
    id,
    name: name || 'Player',
    x: 100 + Math.random() * 200,
    y: 0,
    vx: 0,
    vy: 0,
    width: 35,
    height: 35,
    onGround: false,
    color: '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6,'0'),
    input: { left:false, right:false, jump:false },
    lastInputSeq: 0
  };
}

// Physics/settings (server authoritative)
const GRAVITY = 1000; // px/s^2 (we'll scale with DELTA)
const MOVE_SPEED = 200; // px/s
const JUMP_VELOCITY = 450; // px/s
const FLOOR_H = 12;
const WORLD_WIDTH = 800;
const WORLD_HEIGHT = 450;

// Socket handlers
io.on('connection', (socket) => {
  console.log('socket connected', socket.id);

  // join room request (client sends { name })
  socket.on('join_game', (payload) => {
    const name = (payload && payload.name) ? payload.name : 'Player';
    const player = createPlayer(socket.id, name);
    games[ROOM].players[socket.id] = player;

    // if no "it" yet, make this first player "it"
    if(!games[ROOM].itId) games[ROOM].itId = socket.id;

    socket.join(ROOM);

    // send initial ack with full game state
    socket.emit('joined', { id: socket.id, state: games[ROOM] });

    // notify others about new player
    io.to(ROOM).emit('player_joined', { id: socket.id, player });
  });

  // input update: { seq, input: { left, right, jump } }
  socket.on('input', (msg) => {
    const g = games[ROOM];
    if(!g || !g.players[socket.id]) return;
    const p = g.players[socket.id];
    p.input = msg.input || p.input;
    p.lastInputSeq = msg.seq || p.lastInputSeq;
  });

  socket.on('disconnect', () => {
    console.log('socket disconnected', socket.id);
    const g = games[ROOM];
    if(g && g.players[socket.id]) {
      delete g.players[socket.id];
      // if player was "it", transfer to random player
      if(g.itId === socket.id) {
        const ids = Object.keys(g.players);
        g.itId = ids.length ? ids[Math.floor(Math.random()*ids.length)] : null;
      }
      io.to(ROOM).emit('player_left', { id: socket.id, newItId: g.itId });
    }
  });

  // optional: client can request current state
  socket.on('request_state', () => {
    socket.emit('state', games[ROOM]);
  });
});

// Server tick: simulate physics and broadcast snapshots
setInterval(() => {
  const g = games[ROOM];
  if(!g) return;

  // step each player
  for(const id of Object.keys(g.players)) {
    const p = g.players[id];

    // horizontal velocity
    let targetVx = 0;
    if(p.input.left) targetVx -= MOVE_SPEED;
    if(p.input.right) targetVx += MOVE_SPEED;
    p.vx = targetVx;

    // jump
    if(p.input.jump && p.onGround) {
      p.vy = -JUMP_VELOCITY;
      p.onGround = false;
      // prevent repeated jumps until button released client-side (client will still send)
    }

    // integrate velocities
    p.vy += GRAVITY * DELTA;
    p.x += p.vx * DELTA;
    p.y += p.vy * DELTA;

    // floor collision
    if(p.y + p.height > WORLD_HEIGHT - FLOOR_H) {
      p.y = WORLD_HEIGHT - FLOOR_H - p.height;
      p.vy = 0;
      p.onGround = true;
    }

    // world bounds
    if(p.x < 0) p.x = 0;
    if(p.x + p.width > WORLD_WIDTH) p.x = WORLD_WIDTH - p.width;
    if(p.y < 0) { p.y = 0; p.vy = 0; }
  }

  // tag detection (simple AABB): if the "it" player overlaps any other player → transfer
  const itId = g.itId;
  if(itId && g.players[itId]) {
    const itPlayer = g.players[itId];
    for(const id of Object.keys(g.players)) {
      if(id === itId) continue;
      const other = g.players[id];
      if(itPlayer.x < other.x + other.width &&
         itPlayer.x + itPlayer.width > other.x &&
         itPlayer.y < other.y + other.height &&
         itPlayer.y + itPlayer.height > other.y) {
           // transfer tag
           g.itId = id;
           io.to(ROOM).emit('tagged', { newItId: id, oldItId: itId });
           break;
      }
    }
  }

  // broadcast a compact snapshot (positions only) to clients
  const snapshot = { ts: Date.now(), players: {} };
  for(const id of Object.keys(g.players)) {
    const p = g.players[id];
    snapshot.players[id] = { x: p.x, y: p.y, vx: p.vx, vy: p.vy, w: p.width, h: p.height, color: p.color, name: p.name };
  }
  snapshot.itId = g.itId;

  io.to(ROOM).emit('snapshot', snapshot);

}, 1000 / TICK_RATE);

const fs = require('fs');
const path = require('path');

const ACCOUNTS_FILE = path.join(__dirname, 'accounts.json');
const LEADERBOARD_FILE = path.join(__dirname, 'leaderboard.json');

app.post('/update-score', (req, res) => {
    const { username, highScore } = req.body;
    if (!username || typeof highScore !== 'number') return res.status(400).json({ error: 'Invalid data' });

    // Update accounts.json
    const accounts = JSON.parse(fs.readFileSync(ACCOUNTS_FILE));
    let user = accounts.find(u => u.username === username);
    if (user) {
        if (!user.highscore || highScore > user.highscore) user.highscore = highScore;
    }
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2));

    // Update leaderboard.json
    const leaderboard = JSON.parse(fs.readFileSync(LEADERBOARD_FILE));
    let entry = leaderboard.find(u => u.username === username);
    if (entry) {
        if (highScore > entry.highScore) entry.highScore = highScore;
    } else {
        leaderboard.push({ username, highScore });
    }
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(leaderboard, null, 2));

    res.json({ success: true });
});

// Optional: Endpoint to fetch leaderboard
app.get('/leaderboard', (req, res) => {
    const leaderboard = JSON.parse(fs.readFileSync(LEADERBOARD_FILE));
    res.json({ leaderboard });
});


// start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server + socket.io running at http://localhost:${PORT}`));
