let currentUser = null;

const loginPage = document.getElementById('loginPage');
const loginBtn = document.getElementById('loginBtn');
const loginMsg = document.getElementById('loginMsg');
const mainMenu = document.getElementById('mainMenu');
const logoutBtn = document.getElementById('logoutBtn');
const usernameDisplay = document.getElementById('usernameDisplay');
const sideScrollerTile = document.getElementById('sideScrollerTile');
const gameContainer = document.getElementById('gameContainer');

function showMainMenu() {
    usernameDisplay.textContent = `Vega Bond User: ${currentUser.username}`;
    mainMenu.style.display = 'flex';
    gameContainer.style.display = 'none';

    // Start preview
    startSideScrollerPreview();

    // Create profile circle if it doesn't exist yet
    if (!document.getElementById('profileCircle')) {
        const profileCircle = document.createElement('div');
        profileCircle.id = 'profileCircle';
        document.body.appendChild(profileCircle);
    }

    // Always attach settings listener
    document.getElementById('settingsTile').addEventListener('click', () => {
        settingsModal.style.display = 'flex';
        document.getElementById('musicToggle').checked = localStorage.getItem('musicEnabled') === 'true';
        document.getElementById('darkModeToggle').checked = localStorage.getItem('darkModeEnabled') === 'true';
    });


    // Load profile into circle
    initializeProfileCircle();
}


logoutBtn.onclick = () => {
    currentUser = null;
    mainMenu.style.display = 'none';
    loginPage.style.display = 'flex';
};

document.getElementById('loginBox').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
        document.getElementById('loginBtn').click();
    }
});


loginBtn.onclick = async () => {
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();
    if(!username || !password){ loginMsg.textContent = "Enter username & password."; return; }

    try {
        // Try to register first
        let res = await fetch('/register', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({username,password})
        });
        let data = await res.json();

        if(data.error){
            // Try login
            res = await fetch('/login', {
                method:'POST', headers:{'Content-Type':'application/json'},
                body:JSON.stringify({username,password})
            });
            data = await res.json();
            if(data.error){ loginMsg.textContent = data.error; return; }
        }

        currentUser = { username, password };
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        loginPage.style.display = 'none';
        showMainMenu();

    } catch(err){ loginMsg.textContent = "Server error"; console.error(err); }
};

// Side scroller tile click → start game
sideScrollerTile.addEventListener('click', () => {
    mainMenu.style.display = 'none';
    gameContainer.style.display = 'flex';
    if(typeof startSideScrollerGame === "function") startSideScrollerGame();
    loadLeaderboard();
});



// Multiplayer Modal Logic
const nicknameModal = document.getElementById('nicknameModal');
const nicknameInput = document.getElementById('nicknameInput');
const startMultiplayerBtn = document.getElementById('startMultiplayerBtn');
const cancelMultiplayerBtn = document.getElementById('cancelMultiplayerBtn');

// Show modal when multiplayer tile is clicked
document.getElementById('multiTile').addEventListener('click', () => {
  nicknameInput.value = "";
  nicknameModal.style.display = "flex";
  nicknameInput.focus();
});

// Handle Play button
startMultiplayerBtn.addEventListener('click', () => {
  const nickname = nicknameInput.value.trim() || "Player";
  nicknameModal.style.display = "none";

  // TODO: connect to multiplayer (WebSocket logic here)
  console.log("Starting multiplayer with nickname:", nickname);
});

// Handle Cancel button
cancelMultiplayerBtn.addEventListener('click', () => {
  nicknameModal.style.display = "none";
});

// Allow pressing "Enter" to start multiplayer
nicknameInput.addEventListener('keydown', (e) => {
  if (e.key === "Enter") {
    startMultiplayerBtn.click();
  }
});

// Allow pressing "M" to cancel the modal
document.addEventListener('keydown', (e) => {
  if (nicknameModal.style.display === "flex" && e.key.toLowerCase() === "m") {
    nicknameModal.style.display = "none";
  }
});

// At the bottom of js/main.js
window.addEventListener('DOMContentLoaded', () => {
    const multiplayerHome = document.getElementById('multiplayerHome');
    const mpNicknameInput = document.getElementById('mpNickname');
    const mpStartBtn = document.getElementById('mpStartBtn');
    const mpCancelBtn = document.getElementById('mpCancelBtn');

    document.getElementById('multiTile').addEventListener('click', () => {
      mpNicknameInput.value = "";
      multiplayerHome.style.display = "flex";
      mpNicknameInput.focus();
    });

    mpStartBtn.addEventListener('click', () => {
      const nickname = mpNicknameInput.value.trim() || "Player";
      multiplayerHome.style.display = "none";
      console.log("Starting multiplayer with nickname:", nickname);
    });

    mpCancelBtn.addEventListener('click', () => {
      multiplayerHome.style.display = "none";
    });

    mpNicknameInput.addEventListener('keydown', (e) => {
      if(e.key === "Enter") mpStartBtn.click();
    });

    document.addEventListener('keydown', (e) => {
      if(multiplayerHome.style.display === "flex" && e.key.toLowerCase() === "m"){
        multiplayerHome.style.display = "none";
      }
    });
});

// Load profile from localStorage or use first letter
function loadProfile() {
    const profileCircle = document.getElementById('profileCircle');
    if(!profileCircle || !currentUser) return;

    const stored = localStorage.getItem(`profile_${currentUser.username}`);
    if(stored){
        profileCircle.innerHTML = `<img src="${stored}" />`;
    } else {
        const letter = currentUser.username.charAt(0).toUpperCase();
        profileCircle.textContent = letter;
    }
}


// Open modal when clicking profile circle or settings tile
profileCircle.addEventListener('click', openProfileModal);
document.getElementById('settingsTile').addEventListener('click', openProfileModal);

const profileModal = document.getElementById('profileModal');
const profilePreviewLetter = document.getElementById('profilePreviewLetter');
const profileSaveBtn = document.getElementById('profileSaveBtn');
const profileCancelBtn = document.getElementById('profileCancelBtn');

function openProfileModal(){
    if(!currentUser) return;
    const stored = localStorage.getItem(`profile_${currentUser.username}`);
    if(stored){
        profilePreviewImage.src = stored;
        profilePreviewImage.style.display = 'block';
        profilePreviewLetter.style.display = 'none';
    } else {
        profilePreviewLetter.textContent = currentUser.username.charAt(0).toUpperCase();
        profilePreviewLetter.style.display = 'flex';
        profilePreviewImage.style.display = 'none';
    }
    profileUpload.value = '';
    profileModal.style.display = 'flex';
}

// Handle file upload preview
profileUpload.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if(file){
        const reader = new FileReader();
        reader.onload = function(evt){
            profilePreviewImage.src = evt.target.result;
            profilePreviewImage.style.display = 'block';
            profilePreviewLetter.style.display = 'none';
        };
        reader.readAsDataURL(file);
    }
});

// Save profile
profileSaveBtn.addEventListener('click', () => {
    if(profilePreviewImage.src){
        localStorage.setItem(`profile_${currentUser.username}`, profilePreviewImage.src);
    }
    loadProfile();
    profileModal.style.display = 'none';
});

// Cancel changes
profileCancelBtn.addEventListener('click', () => {
    profileModal.style.display = 'none';
});

// Load profile on login
function initializeProfileCircle() {
    loadProfile();
}

const settingsModal = document.getElementById("settingsModal");
const profileUpload = document.getElementById("profileUpload");
const profilePreviewImage = document.getElementById("profilePreviewImage");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const cancelSettingsBtn = document.getElementById("cancelSettingsBtn");

const profileCircle = document.getElementById("profileCircle");
const settingsTile = document.getElementById("settingsTile");

// Load saved profile image on startup
const savedImage = localStorage.getItem("profileImage");
if (savedImage) {
  profileCircle.src = savedImage;
  profilePreviewImage.src = savedImage;
}

// Open modal when clicking profile circle or settings tile
profileCircle.addEventListener("click", () => {
  settingsModal.style.display = "flex";
});

settingsTile.addEventListener("click", () => {
  settingsModal.style.display = "flex";
});

// Preview image before saving
profileUpload.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = () => {
      profilePreviewImage.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
});

// Save button logic
saveSettingsBtn.addEventListener("click", () => {
  if (profilePreviewImage.src) {
    localStorage.setItem("profileImage", profilePreviewImage.src);
    profileCircle.src = profilePreviewImage.src;
  }
  settingsModal.style.display = "none";
});

// Cancel button logic
cancelSettingsBtn.addEventListener("click", () => {
  settingsModal.style.display = "none";
});


// Close modal with Esc
document.addEventListener('keydown', (e) => {
    if(settingsModal.style.display === 'flex' && e.key === 'Escape'){
        settingsModal.style.display = 'none';
    }
});

// Apply saved settings on load
function applySettings() {
    const musicEnabled = localStorage.getItem('musicEnabled') === 'true';
    const darkModeEnabled = localStorage.getItem('darkModeEnabled') === 'true';
    document.getElementById('musicToggle').checked = musicEnabled;
    document.getElementById('darkModeToggle').checked = darkModeEnabled;

    // Example: dark mode toggle
    if(darkModeEnabled){
        document.body.style.background = '#11111d';
    } else {
        document.body.style.background = '';
    }
}

window.addEventListener('DOMContentLoaded', applySettings);

