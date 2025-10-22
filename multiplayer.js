// multiplayer.js - full replacement (responsive, safe element refs, HUD & Quit fixes)

(() => {
  // State
  let mpSocket = null;
  let mpId = null;
  let mpState = { players: {}, itId: null };
  let localName = null;
  let inputInterval = null;
  const keys = { ArrowLeft:false, ArrowRight:false, ArrowUp:false, ' ':false, a:false, d:false, w:false };

  // DOM refs (initialized when UI created)
  let multiplayerContainer = null;
  let playerList = null;
  let canvas = null;
  let ctx = null;
  let hud = null;
  let quitBtn = null;

  // Utility: safe query
  const $ = (sel) => document.querySelector(sel);

  // --- Event delegation so click is always caught even if #multiTile replaced ---
  document.addEventListener('click', (ev) => {
    const tile = ev.target.closest && ev.target.closest('#multiTile');
    if (tile) {
      ev.preventDefault();
      // defensive hide main menu
      const mainMenu = document.getElementById('mainMenu');
      if (mainMenu) mainMenu.style.display = 'none';
      showMultiplayerHome();
    }
  });

  // Global key handler for quitting with 'M'
  document.addEventListener('keydown', (e) => {
    if (e.key && e.key.toLowerCase() === 'm') {
      // If multiplayer UI visible, leave
      const mpCont = document.getElementById('multiplayerContainer');
      if (mpCont && mpCont.style.display !== 'none') {
        leaveMultiplayer();
      }
      // hide home if visible
      const mpHome = document.getElementById('multiplayerHome');
      if (mpHome && mpHome.style.display !== 'none') mpHome.style.display = 'none';
    }
  });

  // --- Nickname / start screen (created once) ---
  function showMultiplayerHome() {
    let mpHome = document.getElementById('multiplayerHome');
    if (!mpHome) {
      mpHome = document.createElement('div');
      mpHome.id = 'multiplayerHome';
      Object.assign(mpHome.style, {
        position:'fixed',
        top:0, left:0, width:'100vw', height:'100vh',
        display:'flex', alignItems:'center', justifyContent:'center',
        background:'radial-gradient(circle at center, rgba(10,10,20,0.85), rgba(0,0,0,0.95))',
        zIndex: 9999
      });

      const box = document.createElement('div');
      Object.assign(box.style, {
        width:'min(420px, 92%)', maxWidth:'420px', padding:'22px', borderRadius:'12px',
        background:'linear-gradient(180deg,#0f1220,#1a1b2a)', color:'#fff', textAlign:'center',
        boxShadow:'0 12px 40px rgba(0,0,0,0.6)'
      });

      const title = document.createElement('h2');
      title.textContent = 'Multiplayer';
      Object.assign(title.style, { margin:'6px 0 14px', color:'#9be7ff' });

      const input = document.createElement('input');
      input.id = 'mpNickname';
      input.placeholder = 'Enter nickname (optional)';
      // FIX: limit width so it doesn't overflow the box
      Object.assign(input.style, {
        width: '80%', maxWidth: '300px',
        padding:'12px', borderRadius:'8px', border:'none', marginBottom:'12px',
        fontSize:'15px', textAlign:'center', background:'#232536', color:'#fff'
      });

      const playBtn = document.createElement('button');
      playBtn.id = 'mpStartBtn';
      playBtn.textContent = 'Play';
      Object.assign(playBtn.style, {
        width:'60%', minWidth:'140px', padding:'12px', borderRadius:'10px', border:'none',
        fontSize:'16px', cursor:'pointer', background:'linear-gradient(90deg,#00c9ff,#60ffb8)'
      });

      const quitBtnLocal = document.createElement('button');
      quitBtnLocal.id = 'mpCancelBtn';
      quitBtnLocal.textContent = 'Cancel';
      Object.assign(quitBtnLocal.style, {
        marginTop:'12px', width:'60%', minWidth:'140px', padding:'10px', borderRadius:'8px', border:'none',
        background:'#333', color:'#fff', cursor:'pointer'
      });

      box.appendChild(title);
      box.appendChild(input);
      box.appendChild(document.createElement('br'));
      box.appendChild(playBtn);
      box.appendChild(quitBtnLocal);
      mpHome.appendChild(box);
      document.body.appendChild(mpHome);

      playBtn.addEventListener('click', () => {
        localName = input.value.trim() || ('Player' + Math.floor(Math.random()*999));
        mpHome.style.display = 'none';
        showMultiplayerCanvas();
        startMultiplayer(localName);
      });
      quitBtnLocal.addEventListener('click', () => {
        mpHome.style.display = 'none';
        const mainMenu = document.getElementById('mainMenu');
        if (mainMenu) mainMenu.style.display = 'flex';
      });

      // press Enter to start
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') playBtn.click(); });

    } else {
      mpHome.style.display = 'flex';
      const inputEl = document.getElementById('mpNickname');
      if (inputEl) inputEl.focus();
    }
  }

  // --- Build / show multiplayer UI (canvas + player list) ---
  function showMultiplayerCanvas() {
    multiplayerContainer = document.getElementById('multiplayerContainer');
    if (!multiplayerContainer) {
      // container
      multiplayerContainer = document.createElement('div');
      multiplayerContainer.id = 'multiplayerContainer';
      Object.assign(multiplayerContainer.style, {
        position:'fixed', top:0, left:0, width:'100vw', height:'100vh',
        display:'flex', alignItems:'center', justifyContent:'flex-start',
        padding:'28px', gap:'24px', boxSizing:'border-box',
        background:'radial-gradient(circle at center, rgba(0,0,0,0.35), rgba(0,0,0,0.7))',
        zIndex: 9990, overflow:'hidden'
      });

      // left: player list
      const pl = document.createElement('div');
      pl.id = 'playerListContainer';
      Object.assign(pl.style, {
        width:'350px', minHeight:'450px', maxHeight:'80vh', overflowY:'auto',
        background:'rgba(20,20,30,0.92)', borderRadius:'12px', padding:'12px', color:'#fff',
        fontFamily:'sans-serif', boxShadow:'0 10px 30px rgba(0,0,0,0.6)'
      });
      pl.innerHTML = '<h3 style="text-align:center;margin-top:6px;color:#9be7ff">Players</h3><ul id="playerList" style="list-style:none;padding:8px;margin:0;"></ul>';
      multiplayerContainer.appendChild(pl);

      // center: canvas wrapper for responsive scaling
      const canvasWrapper = document.createElement('div');
      canvasWrapper.style.flex = '1 1 auto';
      canvasWrapper.style.display = 'flex';
      canvasWrapper.style.alignItems = 'center';
      canvasWrapper.style.justifyContent = 'center';
      canvasWrapper.style.minWidth = '300px';
      canvasWrapper.style.maxWidth = 'calc(100vw - 300px)';
      canvasWrapper.style.height = '100%';
      canvasWrapper.style.boxSizing = 'border-box';
      multiplayerContainer.appendChild(canvasWrapper);

      // canvas itself (internal pixels remain 900x500)
      canvas = document.createElement('canvas');
      canvas.id = 'mpCanvas';
      canvas.width = 1500;
      canvas.height = 1200;
      // style keeps canvas responsive (CSS) while internal drawing resolution is fixed
      Object.assign(canvas.style, {
        borderRadius:'14px', border:'4px solid rgba(136,136,255,0.25)',
        background:'linear-gradient(#2c2c3e,#1b1b28)', display:'block',
        maxWidth:'100%', maxHeight:'80vh', width:'auto', height:'auto'
      });
      canvasWrapper.appendChild(canvas);

      // store ctx after canvas created
      ctx = canvas.getContext('2d', { alpha:false });

      // HUD — use position: fixed so it won't shift and gets clipped correctly on large screens
      hud = document.createElement('div');
      hud.id = 'mpHUD';
      Object.assign(hud.style, {
        position:'fixed',
        left: 'max(260px, 24%)', // ensure not overlapping player list on narrow screens
        top: '36px',
        right: '160px', // leave space for quit button
        color:'#fff',
        fontFamily:'Arial, sans-serif',
        fontSize:'24px',
        whiteSpace:'nowrap',
        overflow:'hidden',
        textOverflow:'ellipsis',
        maxWidth:'50vw',
        zIndex: 9995,
        pointerEvents: 'none'
      });
      multiplayerContainer.appendChild(hud);

      // Quit button — fixed and large so always visible
      quitBtn = document.createElement('button');
      quitBtn.id = 'mpQuitBtn';
      quitBtn.textContent = 'Quit (M)';
      Object.assign(quitBtn.style, {
        position:'fixed',
        right: '24px',
        top: '28px',
        padding:'12px 18px',
        fontSize:'16px',
        borderRadius:'10px',
        border:'none',
        cursor:'pointer',
        background:'rgba(255,255,255,0.95)',
        color:'#000',
        zIndex: 9996
      });
      quitBtn.addEventListener('click', leaveMultiplayer);
      multiplayerContainer.appendChild(quitBtn);

      document.body.appendChild(multiplayerContainer);

      // store player list reference
      playerList = document.getElementById('playerList');

      // console
      console.log('multiplayer UI created');
    } else {
      // just show it if already exists
      multiplayerContainer.style.display = 'flex';
    }
  }

  // --- Update player list DOM (efficient) ---
  function updatePlayerList(players) {
    if (!playerList) return;
    // Build fragment to reduce reflow
    const frag = document.createDocumentFragment();
    for (const id in players) {
      const item = document.createElement('li');
      item.style.padding = '8px';
      item.style.marginBottom = '6px';
      item.style.borderRadius = '8px';
      item.style.display = 'flex';
      item.style.alignItems = 'center';
      item.style.justifyContent = 'space-between';
      item.style.background = (id === mpId) ? 'rgba(0,200,255,0.08)' : 'transparent';

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';

      const dot = document.createElement('div');
      dot.style.width = '12px';
      dot.style.height = '12px';
      dot.style.borderRadius = '50%';
      dot.style.marginRight = '10px';
      dot.style.background = players[id].color || '#ffcc33';
      left.appendChild(dot);

      const name = document.createElement('div');
      name.textContent = players[id].name || 'Player';
      name.style.maxWidth = '120px';
      name.style.overflow = 'hidden';
      name.style.textOverflow = 'ellipsis';
      name.style.whiteSpace = 'nowrap';
      left.appendChild(name);

      const right = document.createElement('div');
      right.textContent = (mpState.itId === id) ? 'IT' : '';
      right.style.color = (mpState.itId === id) ? '#ff6666' : '#ccc';
      right.style.fontWeight = '700';

      item.appendChild(left);
      item.appendChild(right);
      frag.appendChild(item);
    }
    // replace existing children
    playerList.innerHTML = '';
    playerList.appendChild(frag);
  }

  // --- Start socket, input loop, and render loop ---
  function startMultiplayer(name) {
    // cleanup previous
    if (mpSocket) {
      try { mpSocket.disconnect(); } catch(_) {}
      mpSocket = null;
    }

    // create socket
    mpSocket = io();
    mpSocket.on('connect', () => {
      console.log('mp connected', mpSocket.id);
      mpSocket.emit('join_game', { name });
    });

    mpSocket.on('joined', (d) => {
      mpId = d.id;
      console.log('joined as', mpId);
    });

    mpSocket.on('snapshot', (snap) => {
      mpState = snap || { players: {}, itId: null };
      // update player list DOM immediately
      updatePlayerList(mpState.players || {});
    });

    mpSocket.on('disconnect', () => {
      console.log('mp disconnected');
      if (inputInterval) { clearInterval(inputInterval); inputInterval = null; }
    });

    // input sending ~20Hz
    if (inputInterval) clearInterval(inputInterval);
    inputInterval = setInterval(() => {
      if (!mpSocket || mpSocket.disconnected) return;
      mpSocket.emit('input', {
        input: {
          left: keys.ArrowLeft || keys.a,
          right: keys.ArrowRight || keys.d,
          jump: keys.ArrowUp || keys.w || keys[' ']
        }
      });
    }, 50);

    // keyboard events (attach once)
    window.addEventListener('keydown', _keydown, { passive:false });
    window.addEventListener('keyup', _keyup, { passive:false });

    // start render loop
    requestAnimationFrame(renderLoop);
  }

  function _keydown(e) {
    if (['ArrowLeft','ArrowRight','ArrowUp',' ','a','d','w'].includes(e.key)) e.preventDefault();
    if (keys[e.key] !== undefined) keys[e.key] = true;
  }
  function _keyup(e) {
    if (keys[e.key] !== undefined) keys[e.key] = false;
  }

  // --- Leave multiplayer and cleanup ---
  function leaveMultiplayer() {
    console.log('leaving multiplayer');
    const mpHome = document.getElementById('multiplayerHome');
    if (mpHome) mpHome.style.display = 'none';
    if (multiplayerContainer) multiplayerContainer.style.display = 'none';
    const mainMenu = document.getElementById('mainMenu');
    if (mainMenu) mainMenu.style.display = 'flex';

    try { if (mpSocket) mpSocket.disconnect(); } catch(_) {}
    mpSocket = null;
    mpId = null;
    mpState = { players: {}, itId: null };

    if (inputInterval) { clearInterval(inputInterval); inputInterval = null; }

    window.removeEventListener('keydown', _keydown);
    window.removeEventListener('keyup', _keyup);
  }

  // --- Render loop draws using latest snapshot ---
  function renderLoop() {
    if (!canvas || !ctx) return requestAnimationFrame(renderLoop);

    // scale internal resolution to CSS size automatically (we keep canvas pixel buffer at 900x500)
    // and rely on browser scaling via CSS. If you want to scale drawing resolution dynamically,
    // we'd call ctx.setTransform according to devicePixelRatio.

    // background gradient
    ctx.fillStyle = '#0f1117';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    const g = ctx.createLinearGradient(0,0,0,canvas.height);
    g.addColorStop(0, '#1b1b2f');
    g.addColorStop(1, '#121224');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,canvas.width,canvas.height);

    // floor
    const floorH = 12;
    ctx.fillStyle = '#2f6fb1';
    ctx.fillRect(0, canvas.height - floorH, canvas.width, floorH);

    // players
    const players = mpState.players || {};
    for (const id in players) {
      const p = players[id];
      if (!p) continue;
      const isIt = (mpState.itId === id);

      // glow
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = isIt ? '#ff4444' : (p.color || '#00e0ff');
      ctx.fillRect(p.x - 12, p.y - 12, p.w + 24, p.h + 24);
      ctx.restore();

      // body (rounded)
      ctx.fillStyle = isIt ? '#ff4d4d' : (p.color || '#53d6ff');
      roundRect(ctx, p.x, p.y, p.w, p.h, 8, true, false);

      // name
      ctx.fillStyle = '#ffffff';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.name || 'Player', p.x + (p.w/2), p.y + p.h + 15);

      // IT ring
      if (isIt) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,100,100,0.9)';
        roundRect(ctx, p.x-3, p.y-3, p.w+6, p.h+6, 10, false, true);
      }
    }

    // HUD: keep text short and ellipsize if it's too long (we set CSS earlier)
    if (hud) {
      const you = players[mpId] ? players[mpId].name : '...';
      const itName = (mpState.itId && players[mpState.itId]) ? players[mpState.itId].name : 'none';
      hud.textContent = `You: ${you}  |  Players: ${Object.keys(players).length}  |  It: ${itName}`;
    }

    // make sure left player list shows latest IT highlight (keeps left panel visually synced)
    updatePlayerList(players);

    requestAnimationFrame(renderLoop);
  }

  // helper: rounded rectangle drawing
  function roundRect(ctx, x, y, w, h, r, fill, stroke) {
    if (typeof r === 'undefined') r = 5;
    if (typeof r === 'number') r = {tl:r, tr:r, br:r, bl:r};
    ctx.beginPath();
    ctx.moveTo(x + r.tl, y);
    ctx.lineTo(x + w - r.tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r.tr);
    ctx.lineTo(x + w, y + h - r.br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
    ctx.lineTo(x + r.bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r.bl);
    ctx.lineTo(x, y + r.tl);
    ctx.quadraticCurveTo(x, y, x + r.tl, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  // Expose nothing globally
})();
