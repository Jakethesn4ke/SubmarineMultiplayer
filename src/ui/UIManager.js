import NetworkManager from '../network.js';

class UIManager {
  constructor() {
    this.elements = {
      uiLayer: document.getElementById('ui-layer'),
      mainMenu: document.getElementById('main-menu'),
      lobbyScreen: document.getElementById('lobby-screen'),
      hud: document.getElementById('hud'),
      deathScreen: document.getElementById('death-screen'),
      
      btnCreateLobby: document.getElementById('btn-create-lobby'),
      btnJoinLobby: document.getElementById('btn-join-lobby'),
      btnStartGame: document.getElementById('btn-start-game'),
      btnLeaveLobby: document.getElementById('btn-leave-lobby'),
      inputLobbyCode: document.getElementById('input-lobby-code'),
      lobbyCodeDisplay: document.getElementById('lobby-code-display'),
      playersList: document.getElementById('players-list'),
      
      healthFill: document.getElementById('health-fill'),
      coinsDisplay: document.getElementById('coins-display'),
      depthDisplay: document.getElementById('depth-display'),
      
      upgradeShop: document.getElementById('upgrade-shop'),
      btnToggleShop: document.getElementById('btn-toggle-shop'),
      btnCloseShop: document.getElementById('btn-close-shop'),
      btnUpgrades: document.querySelectorAll('.btn-upgrade'),
      
      btnRespawn: document.getElementById('btn-respawn')
    };

    this.setupListeners();
  }

  setupListeners() {
    this.elements.btnCreateLobby.addEventListener('click', () => {
      NetworkManager.createLobby();
    });

    this.elements.btnJoinLobby.addEventListener('click', () => {
      const code = this.elements.inputLobbyCode.value.trim().toUpperCase();
      if (code.length === 4) {
        NetworkManager.joinLobby(code);
      } else {
        alert("Enter a valid 4-letter code");
      }
    });

    this.elements.btnLeaveLobby.addEventListener('click', () => {
      NetworkManager.leaveLobby();
      this.showMainMenu();
    });

    this.elements.btnStartGame.addEventListener('click', () => {
      NetworkManager.startGame();
    });

    this.elements.btnToggleShop.addEventListener('click', () => {
      this.elements.upgradeShop.classList.toggle('hidden');
    });

    this.elements.btnCloseShop.addEventListener('click', () => {
      this.elements.upgradeShop.classList.add('hidden');
    });

    this.elements.btnUpgrades.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const type = e.target.dataset.upgrade;
        // Broadcast local event or call GameManager to buy upgrade
        window.dispatchEvent(new CustomEvent('buy_upgrade', { detail: type }));
      });
    });
    
    this.elements.btnRespawn.addEventListener('click', () => {
      // Logic for spectate/respawn
      this.elements.deathScreen.classList.add('hidden');
      this.showMainMenu(); // Or just let them spectate for now by leaving death screen hidden
      NetworkManager.leaveLobby();
    });
  }

  showMainMenu() {
    this.elements.uiLayer.style.pointerEvents = 'auto';
    this.elements.mainMenu.classList.remove('hidden');
    setTimeout(() => this.elements.mainMenu.classList.add('active'), 10);
    
    this.elements.lobbyScreen.classList.remove('active');
    setTimeout(() => this.elements.lobbyScreen.classList.add('hidden'), 300);
    
    this.elements.hud.classList.add('hidden');
    this.elements.deathScreen.classList.add('hidden');
  }

  showLobby(code) {
    this.elements.lobbyCodeDisplay.textContent = code;
    
    this.elements.mainMenu.classList.remove('active');
    setTimeout(() => {
      this.elements.mainMenu.classList.add('hidden');
      this.elements.lobbyScreen.classList.remove('hidden');
      setTimeout(() => this.elements.lobbyScreen.classList.add('active'), 10);
    }, 300);
  }

  updateLobbyPlayers(players, hostId, localId) {
    this.elements.playersList.innerHTML = '';
    players.forEach(p => {
      const el = document.createElement('div');
      el.className = `player-entry ${p.id === localId ? 'player-you' : ''}`;
      el.textContent = `Player ${p.id.substr(0,4)} ${p.id === hostId ? '(Host)' : ''}`;
      this.elements.playersList.appendChild(el);
    });

    if (hostId === localId) {
      this.elements.btnStartGame.classList.remove('hidden');
    } else {
      this.elements.btnStartGame.classList.add('hidden');
    }
  }

  startGame() {
    this.elements.lobbyScreen.classList.remove('active');
    setTimeout(() => {
      this.elements.lobbyScreen.classList.add('hidden');
      this.elements.uiLayer.style.pointerEvents = 'none'; // let clicks pass through to game
      this.elements.hud.classList.remove('hidden');
    }, 300);
  }

  updateHealth(health, maxHealth) {
    const percent = Math.max(0, Math.min(100, (health / maxHealth) * 100));
    this.elements.healthFill.style.width = `${percent}%`;
    if (percent < 30) {
      this.elements.healthFill.style.background = 'linear-gradient(90deg, #ff0000, #ff5555)';
    } else {
      this.elements.healthFill.style.background = 'linear-gradient(90deg, #00ff66, #00cc55)';
    }
  }

  updateCoins(coins) {
    this.elements.coinsDisplay.textContent = coins;
    // Simple animation
    this.elements.coinsDisplay.style.transform = 'scale(1.5)';
    setTimeout(() => this.elements.coinsDisplay.style.transform = 'scale(1)', 200);
  }

  updateDepth(depthLevel) {
    this.elements.depthDisplay.textContent = `Level ${depthLevel}`;
  }
  
  showDeathScreen() {
    this.elements.uiLayer.style.pointerEvents = 'auto';
    this.elements.hud.classList.add('hidden');
    this.elements.deathScreen.classList.remove('hidden');
  }
}

export default new UIManager();
