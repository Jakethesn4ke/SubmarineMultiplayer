import { io } from 'socket.io-client';
import UIManager from './ui/UIManager.js';
import GameManager from './game/GameManager.js';

class NetworkManager {
  constructor() {
    this.socket = io({ autoConnect: false });
    this.lobbyCode = null;
    this.setupListeners();
  }

  connect() {
    this.socket.connect();
  }

  setupListeners() {
    this.socket.on('connect', () => {
      console.log('Connected to server');
    });

    // Lobby events
    this.socket.on('lobby_created', (data) => {
      this.lobbyCode = data.code;
      UIManager.showLobby(data.code);
    });

    this.socket.on('lobby_joined', (data) => {
      this.lobbyCode = data.code;
      UIManager.showLobby(data.code);
    });

    this.socket.on('lobby_error', (data) => {
      alert(data.message);
    });

    this.socket.on('lobby_update', (data) => {
      UIManager.updateLobbyPlayers(data.players, data.host, this.socket.id);
    });

    this.socket.on('game_started', () => {
      UIManager.startGame();
      GameManager.initGame();
    });

    // Game events
    this.socket.on('game_state_update', (data) => {
      if (GameManager.isPlaying) {
        GameManager.updateStateFromServer(data.players);
      }
    });
    
    this.socket.on('projectile_spawned', (data) => {
      if (GameManager.isPlaying) {
        GameManager.spawnProjectileFromServer(data);
      }
    });

    this.socket.on('player_hit', (data) => {
      if (GameManager.isPlaying) {
        GameManager.handlePlayerHit(data);
      }
    });
    
    this.socket.on('player_died', (data) => {
      if (GameManager.isPlaying) {
        GameManager.handlePlayerDeath(data.targetId);
      }
    });

    this.socket.on('coin_spawned', (data) => {
      if (GameManager.isPlaying) {
        GameManager.spawnCoin(data);
      }
    });

    this.socket.on('coin_collected', (data) => {
      if (GameManager.isPlaying) {
        GameManager.removeCoin(data.coinId);
        if (data.playerId === this.socket.id) {
          UIManager.updateCoins(data.totalCoins);
        }
      }
    });

    this.socket.on('upgrade_success', (data) => {
      if (GameManager.isPlaying) {
        GameManager.handleUpgradeSuccess(data.type, data.newCoins);
      }
    });
    this.socket.on('coins_rewarded', (data) => {
      if (GameManager.isPlaying) {
        GameManager.handleCoinsRewarded(data.totalCoins);
      }
    });
  }

  createLobby() {
    this.connect();
    this.socket.emit('create_lobby');
  }

  joinLobby(code) {
    this.connect();
    this.socket.emit('join_lobby', code);
  }

  leaveLobby() {
    this.socket.emit('leave_lobby');
    this.lobbyCode = null;
    this.socket.disconnect();
  }

  startGame() {
    this.socket.emit('start_game');
  }

  sendPlayerUpdate(data) {
    if (this.socket.connected) {
      this.socket.emit('player_update', data);
    }
  }

  sendProjectileSpawn(data) {
    if (this.socket.connected) {
      this.socket.emit('spawn_projectile', data);
    }
  }

  sendProjectileHit(targetId, damage, shooterId) {
    if (this.socket.connected) {
      this.socket.emit('projectile_hit', { targetId, damage, shooterId });
    }
  }

  sendCoinCollect(coinId) {
    if (this.socket.connected) {
      this.socket.emit('collect_coin', { coinId });
    }
  }

  sendBuyUpgrade(type) {
    if (this.socket.connected) {
      this.socket.emit('buy_upgrade', { type });
    }
  }

  sendSpawnCoinAt(x, y) {
    if (this.socket.connected) {
      this.socket.emit('spawn_coin_at', { x, y });
    }
  }
}

export default new NetworkManager();
