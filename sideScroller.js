// sideScroller.js - fixed version
// Usage: call startSideScrollerGame() after showing #gameContainer and #leaderboardContainer

let keys = {};

(async () => {
    await loadHighScore();
    await loadGlobalLeaderboard();
    resetGame();
    gameLoop();
})();


function startSideScrollerGame() {
    const canvas = document.getElementById("gameCanvas");
    const title = document.getElementById("gameTitle");
    const leaderboardContainer = document.getElementById('leaderboardContainer');

    if (!canvas) {  
        console.error('Game canvas not found.');
        return;
    }

    const ctx = canvas.getContext("2d");

    // Maintain aspect ratio (e.g. 16:9)
    const aspectRatio = 16 / 9;

    function resizeCanvas() {
        const width = window.innerWidth * 0.9;
        const height = Math.min(window.innerHeight * 0.8, width / aspectRatio);
        canvas.width = width;
        canvas.height = height;
    }

    // Resize dynamically
    window.addEventListener("resize", resizeCanvas);
    resizeCanvas();

    // Style title above canvas
    if (title) {
        title.style.display = "block";
        title.style.textAlign = "center";
        title.style.color = "#fff";
        title.style.fontSize = "2rem";
        title.style.fontFamily = "Arial, sans-serif";
        title.style.marginBottom = "10px";
        title.style.animation = "fadeIn 1s ease-out";
    }

    // Animate leaderboard like player list (fade + slide)
    if (leaderboardContainer) {
        leaderboardContainer.style.transition = "transform 0.6s ease, opacity 0.6s ease";
        leaderboardContainer.style.opacity = "0";
        leaderboardContainer.style.transform = "translateX(50px)";
        setTimeout(() => {
            leaderboardContainer.style.opacity = "1";
            leaderboardContainer.style.transform = "translateX(0)";
        }, 400);
    }


    // set logical size
    canvas.width = 1350;
    canvas.height = 800;

    // Load currentUser from localStorage (index.html sets this before calling start)
    const currentUser = JSON.parse(localStorage.getItem('currentUser')) || { username: "Guest", password: "" };

    const player = { x:100, y:0, width:35, height:35, dx:0, dy:0, onGround:false };
    const GRAVITY = 0.5;
    const PLAYER_SPEED = 6;
    const JUMP_POWER = 14;
    const MAX_OBSTACLE_HEIGHT = 140;
    let obstacles = [];
    let obstaclesPassed = 0;
    let gameOver = false;
    let spawnTimer = 0;
    let baseSpeed = 3;
    let speedIncrement = 0.5;
    let speedIncreaseInterval = 10;
    let highScore = 0;
    let frameCounter = 0; // used to throttle leaderboard updates

    // Leaderboard UI (these elements exist in your index.html)
    const leaderboardList = document.getElementById('leaderboardList');
    const playerRankDisplay = document.getElementById('playerRank');
    
    
    // Leaderboard optional constants
    // const res = await fetch('/leaderboard');
    // const data = await res.json();
    // if (data.success) leaderboard = data.leaderboard;


    // In-memory leaderboard fallback (localStorage)
    let leaderboard = JSON.parse(localStorage.getItem('cupcakeLeaderboard')) || [];

    let score = 0;

    async function loadHighScore() {
        if (currentUser && currentUser.username) {
            try {
                const res = await fetch('/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: currentUser.username,
                        password: currentUser.password
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    highScore = data.highScore || 0;
                }
            } catch (err) {
                console.warn('Could not load highscore from server:', err);
            }
        } else {
            // fallback for local play
            const local = localStorage.getItem('highScore');
            if (local) highScore = parseInt(local);
        }
        
    }
    


    // Fetch global leaderboard from server and update local leaderboard array
    async function loadGlobalLeaderboard() {
        try {
            const res = await fetch('/leaderboard');
            if (!res.ok) throw new Error('server leaderboard fetch failed');
            const data = await res.json();
            if (data.success && Array.isArray(data.leaderboard)) {
                leaderboard = data.leaderboard.map(e => ({ 
                    username: e.username, 
                    score: e.highScore || 0 
                }));
                updateLeaderboardDisplay();
            }
        } catch (err) {
            console.error('Error fetching leaderboard');
        }
        
    }

    // Update leaderboard array from server-provided structure (if used elsewhere)
    function updateLeaderboardFromServer(list) {
        leaderboard = list.slice(0,100).map(e => ({ username: e.username, score: e.highScore || 0 }));
        localStorage.setItem('cupcakeLeaderboard', JSON.stringify(leaderboard));
        updateLeaderboardDisplay();
    }

    // Display leaderboard DOM from current 'leaderboard' array
    function updateLeaderboardDisplay() {
        if (!leaderboardList) return;
        leaderboardList.innerHTML = '';
        // sort descending
        leaderboard.sort((a,b) => (b.score||0) - (a.score||0));
        leaderboard.forEach((entry, index) => {
            const li = document.createElement('li');
            li.innerHTML = `<span><span class="rank">${index+1}.</span> ${escapeHtml(entry.username)}</span> <span>${escapeHtml(String(entry.score||0))}</span>`;
            leaderboardList.appendChild(li);
        });

        const rank = leaderboard.findIndex(e => e.username === currentUser.username);
        if (rank !== -1) {
            playerRankDisplay.textContent = `You are #${rank + 1} of ${leaderboard.length} players`;
        } else {
            playerRankDisplay.textContent = `You haven't played yet.`;
        }
    }

    // Show the leaderboard container (non-destructive)
    function showLeaderboard() {
        if (!leaderboardContainer) return;
        leaderboardContainer.style.display = 'block';
        // Throttle the DOM update so it isn't called every single frame.
        frameCounter++;
        if (frameCounter % 20 === 0) { // about ~3 times per second at 60fps
            updateLeaderboardDisplay();
        }
    }

    // Attempt to load the user's stored high score from server
    (async () => {
        if (currentUser && currentUser.username && currentUser.password) {
            try {
                const res = await fetch('/login', {
                    method: 'POST',
                    headers: {'Content-Type':'application/json'},
                    body: JSON.stringify({ 
                        username: currentUser.username, 
                        password: currentUser.password 
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    highScore = data.highScore || 0;
                    console.log(`Loaded highscore for ${currentUser.username}: ${highScore}`);
                }
            } catch (err) {
                console.warn('Could not load user highscore from server:', err.message);
                // ignore server error, continue with local fallback
            }
        } else {
            const local = localStorage.getItem('highScore');
            if (local) highScore = parseInt(local);
        }

        // load global leaderboard (server or fallback)
        loadGlobalLeaderboard();
    })();

    // Save highscore to server/local fallback
    function saveHighscoreToServer(username, highScoreValue) {
        if (currentUser && currentUser.username && currentUser.password) {
            fetch('/update-score', {
                method: 'POST',
                headers: {'Content-Type':'application/json'},
                body: JSON.stringify({ username: currentUser.username, password: currentUser.password, highScore: highScoreValue })
            }).then(res => {
                if (res.ok) return res.json();
                throw new Error('server update failed');
            }).then(() => {
                // refresh global leaderboard
                loadGlobalLeaderboard();
            }).catch(() => {
                // server error -> fallback to local
                saveHighscoreLocal(username, highScoreValue);
            });
        } else {
            // not logged in -> local
            saveHighscoreLocal(username, highScoreValue);
        }
    }

    // Local fallback: write into localStorage "accounts" (simple)
    function saveHighscoreLocal(username, score) {
        let accounts = JSON.parse(localStorage.getItem('accounts')) || [];
        let u = accounts.find(a => a.username === username);
        if (u) {
            if (!u.highscore || score > u.highscore) u.highscore = score;
        } else {
            accounts.push({ username, highscore: score });
        }
        localStorage.setItem('accounts', JSON.stringify(accounts));
    }

    // Reset player to sensible start (on ground)
    function resetGame() {
        loadHighScore();
        const floorH = 12;
        player.x = 100;
        player.dx = 0;
        player.dy = 0;
        player.onGround = true;
        // start player on the ground
        player.y = canvas.height - floorH - player.height;
        obstacles = [];
        obstaclesPassed = 0;
        spawnTimer = 0;
        gameOver = false;
        frameCounter = 0;
    }

    function update() {
        if (gameOver) return;

        // horizontal movement
        player.dx = 0;
        if (keys['ArrowLeft'] || keys['a']) player.dx = -PLAYER_SPEED;
        if (keys['ArrowRight'] || keys['d']) player.dx = PLAYER_SPEED;
        player.x += player.dx;

        // jump
        if ((keys['ArrowUp'] || keys['w'] || keys[' ']) && player.onGround) {
            player.dy = -JUMP_POWER;
            player.onGround = false;
        }

        // if ((keys[' '] || keys['Space']) && player.onGround) {
        //    gameOver = true; // space to end game
        // }

        // gravity
        player.dy += GRAVITY;
        player.y += player.dy;

        const floorH = 12;
        // floor collision
        if (player.y + player.height > canvas.height - floorH) {
            player.y = canvas.height - floorH - player.height;
            player.dy = 0;
            player.onGround = true;
        }

        // left/right barriers
        if (player.x < 0) player.x = 0;
        if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;

        // spawn obstacles
        spawnTimer++;
        if (spawnTimer > 60 + Math.random()*40) {
            spawnTimer = 0;
            const h = 20 + Math.random()*(MAX_OBSTACLE_HEIGHT - 20);
            const y = canvas.height - floorH - h;
            const speed = baseSpeed + Math.floor(obstaclesPassed / speedIncreaseInterval) * speedIncrement;
            obstacles.push({ x: canvas.width, y: y, width: 30, height: h, speed: speed });
        }

        // move obstacles and detect collision
        for (let i = obstacles.length - 1; i >= 0; i--) {
            const obs = obstacles[i];
            obs.x -= obs.speed;
            if (player.x < obs.x + obs.width && player.x + player.width > obs.x &&
                player.y < obs.y + obs.height && player.y + player.height > obs.y) {
                // collision -> game over
                gameOver = true;

                // update highscore if necessary
                if (obstaclesPassed > highScore) {
                    highScore = obstaclesPassed;

                    fetch('/update-score', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ username: currentUser.username, highScore: highScore})
                    })
                    .then(res => res.json())
                    .then(data => {
                        if (data.success) {
                            loadGlobalLeaderboard(); // refresh leaderboard display
                        } else {
                            console.warn('Failed to save highscore on server');
                        }
                    })
                    .catch(err => {
                        console.warn('Server unreachable, saving locally', err);
                        saveHighscoreLocal(currentUser.username, highScore);
                    });
                }



                // local leaderboard update too
                updateLeaderboardLocal(obstaclesPassed);
            }
            if (obs.x + obs.width < 0) {
                obstacles.splice(i, 1);
                obstaclesPassed++;
            }
        }
    }

    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // background
        const grd = ctx.createLinearGradient(0, 0, 0, canvas.height);
        grd.addColorStop(0, '#1b1b28');
        grd.addColorStop(1, '#0f0f21');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // ground
        ctx.fillStyle = '#4da6ff';
        ctx.fillRect(0, canvas.height - 12, canvas.width, 12);

        // player
        ctx.fillStyle = '#ff4d4d';
        ctx.fillRect(player.x, player.y, player.width, player.height);

        // obstacles
        ctx.fillStyle = '#ffaa33';
        for (const obs of obstacles) ctx.fillRect(obs.x, obs.y, obs.width, obs.height);

        // UI
        ctx.fillStyle = '#fff';
        ctx.font = '18px Arial';
        ctx.textAlign = 'left';
        ctx.fillText(`Obstacles Passed: ${obstaclesPassed}`, 20, 30);
        ctx.fillText(`High Score: ${highScore}`, 20, 55);

        if (gameOver) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#ff5555';
            ctx.font = '40px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('Game Over', canvas.width / 2, canvas.height / 2 - 40);
            ctx.fillStyle = '#fff';
            ctx.font = '24px Arial';
            ctx.fillText('Press R to Restart', canvas.width / 2, canvas.height / 2 + 10);
            ctx.fillText('Press M for Main Menu', canvas.width / 2, canvas.height / 2 + 50);
        }

        // update leaderboard display occasionally (throttled)
        showLeaderboard();
    }

    function gameLoop() {
        update();
        draw();
        requestAnimationFrame(gameLoop);
    }

    // Input handlers
    function keydownHandler(e) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
        keys[e.key] = true;

        if (gameOver && e.key.toLowerCase() === 'r') {
            resetGame();
        }

        // Press M to return to main menu
        if (e.key.toLowerCase() === 'm') {
            document.getElementById('gameContainer').style.display = 'none';
            const mainMenu = document.getElementById('mainMenu');
            if (mainMenu) mainMenu.style.display = 'flex';
        }
    }

    function keyupHandler(e) { keys[e.key] = false; }

    document.addEventListener('keydown', keydownHandler);
    document.addEventListener('keyup', keyupHandler);

    // ========================
    // LOCAL HIGHSCORE / LEADERBOARD HELPERS
    // ========================

    function saveHighscoreLocal(username, score) {
        let accounts = JSON.parse(localStorage.getItem('accounts')) || [];
        let user = accounts.find(u => u.username === username);
        if (user) {
            if (!user.highscore || score > user.highscore) user.highscore = score;
        } else {
            accounts.push({ username, highscore: score });
        }
        localStorage.setItem('accounts', JSON.stringify(accounts));
    }

    function updateLeaderboardLocal(score) {
        // update local accounts storage
        saveHighscoreLocal(currentUser.username, score);

        // update in-memory leaderboard array
        const existing = leaderboard.find(e => e.username === currentUser.username);
        if (existing) {
            if (score > existing.score) existing.score = score;
        } else {
            leaderboard.push({ username: currentUser.username, score });
        }
        // persist
        localStorage.setItem('cupcakeLeaderboard', JSON.stringify(leaderboard));
        // refresh display immediately
        updateLeaderboardDisplay();
    }

    // Simple escape helper
    function escapeHtml(s) {
        if (typeof s !== 'string') return s;
        return s.replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; });
    }

    // Start everything
    resetGame();
    gameLoop();

    // Expose a stop method for cleanup if desired
    return {
        stop: () => {
            document.removeEventListener('keydown', keydownHandler);
            document.removeEventListener('keyup', keyupHandler);
        }
    };
}
