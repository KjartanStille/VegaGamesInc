// js/multiplayer.js
// Multiplayer CupCake Game client

let mpSocket = null;
let mpId = null;
let mpState = { players: {}, itId: null };
let localName = null;

// Create multiplayer view when user clicks "Multiplayer" tile
document.addEventListener('DOMContentLoaded', () => {
  const multiTile = document.getElementById('multiTile');
  if (!multiTile) return;

  multiTile.addEventListener('click', () => {
    // hide main menu
    document.getElementById('mainMenu').style.display = 'none';

    // show multiplayer home screen (nickname input + play + quit)
    showMultiplayerHome();
  });
});

function showMultiplayerHome() {
  let mpHome = document.getElementById('multiplayerHome');
  if (!mpHome) {
    mpHome = document.createElement('div');
    mpHome.id = 'multiplayerHome';
    mpHome.style.position = 'absolute';
    mpHome.style.top = '0';
    mpHome.style.left = '0';
    mpHome.style.width = '100%';
    mpHome.style.height = '100%';
    mpHome.style.background = 'radial-gradient(circle at center, #22223b, #0e0e16)';
    mpHome.style.display = 'flex';
    mpHome.style.flexDirection = 'column';
    mpHome.style.alignItems = 'center';
    mpHome.style.justifyContent = 'center';
    mpHome.style.zIndex = '50';

    // nickname input
    const input = document.createElement('input');
    input.id = 'mpNickname';
    input.type = 'text';
    input.placeholder = 'Enter nickname (optional)';
    input.style.padding = '12px';
    input.style.marginBottom = '20px';
    input.style.borderRadius = '8px';
    input.style.border = 'none';
    input.style.fontSize = '16px';
    mpHome.appendChild(input);

    // Play button
    const playBtn = document.createElement('button');
    playBtn.id = 'mpStartBtn';
    playBtn.textContent = 'Play';
    playBtn.style.padding = '12px 24px';
    playBtn.style.background = 'linear-gradient(90deg,#00ff7f,#00cc55)';
    playBtn.style.border = 'none';
    playBtn.style.borderRadius = '8px';
    playBtn.style.fontSize = '16px';
    playBtn.style.cursor = 'pointer';
    mpHome.appendChild(playBtn);

    // Quit button (top-right)
    const quitBtn = document.createElement('button');
    quitBtn.id = 'mpCancelBtn';
    quitBtn.textContent = 'Quit: Press M';
    quitBtn.style.position = 'absolute';
    quitBtn.style.top = '12px';
    quitBtn.style.right = '12px';
    quitBtn.style.padding = '8px 12px';
    quitBtn.style.border = 'none';
    quitBtn.style.borderRadius = '6px';
    quitBtn.style.cursor = 'pointer';
    quitBtn.style.background = '#fff';
    quitBtn.style.color = '#000';
    mpHome.appendChild(quitBtn);

    document.body.appendChild(mpHome);

    // Play button handler
    playBtn.addEventListener('click', () => {
      localName = input.value.trim() || ('Player' + Math.floor(Math.random() * 1000));
      mpHome.style.display = 'none';
      showMultiplayerCanvas();
      startMultiplayer(localName);
    });

    // Quit button handler
    quitBtn.addEventListener('click', () => {
      mpHome.remove();
      document.getElementById('mainMenu').style.display = 'flex';
    });

    // Quit with M key
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'm' && mpHome.parentNode) {
        mpHome.remove();
        document.getElementById('mainMenu').style.display = 'flex';
      }
    });
  } else {
    mpHome.style.display = 'flex';
  }
}

function showMultiplayerCanvas() {
  let mpContainer = document.getElementById('mpContainer');
  if (!mpContainer) {
    mpContainer = document.createElement('div');
    mpContainer.id = 'mpContainer';
    mpContainer.style.position = 'absolute';
    mpContainer.style.top = '0';
    mpContainer.style.left = '0';
    mpContainer.style.width = '100%';
    mpContainer.style.height = '100%';
    mpContainer.style.display = 'flex';
    mpContainer.style.alignItems = 'center';
    mpContainer.style.justifyContent = 'center';
    mpContainer.style.background = 'radial-gradient(circle at center, rgba(0,0,0,0.6), rgba(0,0,0,0.85))';
    mpContainer.style.zIndex = '20';

    const canvas = document.createElement('canvas');
    canvas.id = 'mpCanvas';
    canvas.width = 900;
    canvas.height = 500;
    canvas.style.border = '4px solid #8888ff';
    canvas.style.borderRadius = '12px';
    canvas.style.background = 'linear-gradient(#2c2c3e,#1b1b28)';
    mpContainer.appendChild(canvas);

    // HUD
    const hud = document.createElement('div');
    hud.id = 'mpHUD';
    hud.style.position = 'absolute';
    hud.style.top = '12px';
    hud.style.left = '12px';
    hud.style.color = '#fff';
    hud.style.font = '16px Arial';
    mpContainer.appendChild(hud);

    // Quit button
    const quit = document.createElement('button');
    quit.textContent = 'Quit (M)';
    quit.style.position = 'absolute';
    quit.style.top = '12px';
    quit.style.right = '12px';
    quit.style.padding = '8px 12px';
    quit.style.borderRadius = '6px';
    quit.style.border = 'none';
    quit.style.cursor = 'pointer';
    mpContainer.appendChild(quit);
    quit.addEventListener('click', leaveMultiplayer);

    document.body.appendChild(mpContainer);
  } else {
    mpContainer.style.display = 'flex';
  }
}

function leaveMultiplayer() {
  const mpContainer = document.getElementById('mpContainer');
  if (mpContainer) mpContainer.remove();
  document.getElementById('mainMenu').style.display = 'flex';
  if (mpSocket) {
    mpSocket.disconnect();
    mpSocket = null;
  }
}

// Multiplayer connection + rendering
function startMultiplayer(name) {
  if (mpSocket) mpSocket.disconnect();
  mpSocket = io(); // make sure /socket.io/socket.io.js is loaded

  mpSocket.on('connect', () => {
    mpSocket.emit('join_game', { name });
  });

  mpSocket.on('joined', (data) => {
    mpId = data.id;
  });

  mpSocket.on('snapshot', (snap) => {
    mpState = snap;
  });

  // Input handling
  const keys = { ArrowLeft:false, ArrowRight:false, ArrowUp:false, ' ':false, a:false, d:false, w:false };
  let seq = 0;
  function sendInput() {
    if (!mpSocket || mpSocket.disconnected) return;
    seq++;
    mpSocket.emit('input', { seq, input: { left: keys.ArrowLeft || keys.a, right: keys.ArrowRight || keys.d, jump: keys.ArrowUp || keys.w || keys[' '] }});
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft','ArrowRight','ArrowUp',' ','a','d','w'].includes(e.key)) e.preventDefault();
    if (keys[e.key] !== undefined) keys[e.key] = true;
    if (e.key.toLowerCase() === 'm') leaveMultiplayer();
  }, {passive:false});
  window.addEventListener('keyup', (e) => {
    if (keys[e.key] !== undefined) keys[e.key] = false;
  });

  const inputInterval = setInterval(sendInput, 50);

  // Rendering loop
  const canvas = document.getElementById('mpCanvas');
  const ctx = canvas.getContext('2d');

  function drawLoop() {
    ctx.clearRect(0,0,canvas.width,canvas.height);

    // floor
    const floorH = 12;
    ctx.fillStyle = '#4da6ff';
    ctx.fillRect(0, canvas.height - floorH, canvas.width, floorH);

    const players = mpState.players || {};
    for (const id in players) {
      const p = players[id];
      const isIt = mpState.itId === id;
      ctx.fillStyle = isIt ? '#ff3333' : (p.color || '#ff4d4d');
      ctx.fillRect(p.x, p.y, p.w, p.h);
      // name below
      ctx.fillStyle = '#ffffff';
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(p.name || 'Player', p.x + p.w/2, p.y + p.h + 14);
    }

    // HUD
    const hud = document.getElementById('mpHUD');
    if (hud) {
      hud.textContent = 'You: ' + (players[mpId] ? players[mpId].name : '...') +
                        ' | Players: ' + Object.keys(players).length +
                        ' | It: ' + (mpState.itId && players[mpState.itId] ? players[mpState.itId].name : 'none');
    }

    requestAnimationFrame(drawLoop);
  }
  requestAnimationFrame(drawLoop);

  mpSocket.on('disconnect', () => {
    clearInterval(inputInterval);
  });
}
