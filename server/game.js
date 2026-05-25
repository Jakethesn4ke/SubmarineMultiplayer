import { lobbies, socketToLobby } from './lobby.js';

let ioRef;

// Server-side game state
// Lobbies will hold game state in lobby.gameStateObj
const TICK_RATE = 20; // 20 times a second

export function initializeGameLoop(io) {
  ioRef = io;

  // Listen to client events
  io.on('connection', (socket) => {
    socket.on('player_update', (data) => {
      const code = socketToLobby.get(socket.id);
      if (!code) return;
      const lobby = lobbies.get(code);
      if (lobby && lobby.gameState === 'playing') {
        if (!lobby.gameStateObj) initGameState(lobby);
        
        // Update player data
        lobby.gameStateObj.players[socket.id] = {
          ...lobby.gameStateObj.players[socket.id],
          ...data,
          id: socket.id
        };
      }
    });

    socket.on('spawn_projectile', (data) => {
      const code = socketToLobby.get(socket.id);
      if (!code) return;
      const lobby = lobbies.get(code);
      if (lobby && lobby.gameState === 'playing') {
        // Broadcast projectile spawn to EVERYONE (including sender)
        ioRef.to(code).emit('projectile_spawned', {
          ...data,
          ownerId: socket.id
        });
      }
    });

    socket.on('projectile_hit', (data) => {
      const code = socketToLobby.get(socket.id);
      if (!code) return;
      const lobby = lobbies.get(code);
      if (lobby && lobby.gameState === 'playing') {
        // Simple client-authoritative hit detection
        if (lobby.gameStateObj.players[data.targetId]) {
          lobby.gameStateObj.players[data.targetId].health -= data.damage;
          ioRef.to(code).emit('player_hit', {
            targetId: data.targetId,
            damage: data.damage,
            newHealth: lobby.gameStateObj.players[data.targetId].health
          });

          if (lobby.gameStateObj.players[data.targetId].health <= 0) {
             ioRef.to(code).emit('player_died', { targetId: data.targetId });
             
             // Kill reward
             if (data.shooterId && lobby.gameStateObj.players[data.shooterId]) {
               lobby.gameStateObj.players[data.shooterId].coins += 5;
               ioRef.to(data.shooterId).emit('coins_rewarded', { totalCoins: lobby.gameStateObj.players[data.shooterId].coins });
             }
          }
        }
      }
    });
    
    socket.on('collect_coin', (data) => {
      const code = socketToLobby.get(socket.id);
      if (!code) return;
      const lobby = lobbies.get(code);
      if (lobby && lobby.gameState === 'playing') {
        const coinIndex = lobby.gameStateObj.coins.findIndex(c => c.id === data.coinId);
        if (coinIndex !== -1) {
          // Coin exists, collect it
          lobby.gameStateObj.coins.splice(coinIndex, 1);
          if (!lobby.gameStateObj.players[socket.id].coins) lobby.gameStateObj.players[socket.id].coins = 0;
          lobby.gameStateObj.players[socket.id].coins += 1;
          
          io.to(code).emit('coin_collected', {
            coinId: data.coinId,
            playerId: socket.id,
            totalCoins: lobby.gameStateObj.players[socket.id].coins
          });
        }
      }
    });

    socket.on('buy_upgrade', (data) => {
      const code = socketToLobby.get(socket.id);
      if (!code) return;
      const lobby = lobbies.get(code);
      if (lobby && lobby.gameState === 'playing') {
        const player = lobby.gameStateObj.players[socket.id];
        if (player) {
          const costs = { 
            health: 10, speed: 15, firerate: 20,
            twin: 30, spread: 40, depthcharge: 50, mine: 50, homing: 80
          };
          const cost = costs[data.type];
          if (cost && player.coins >= cost) {
            player.coins -= cost;
            socket.emit('upgrade_success', { type: data.type, newCoins: player.coins });
          }
        }
      }
    });

    socket.on('spawn_coin_at', (data) => {
      const code = socketToLobby.get(socket.id);
      if (!code) return;
      const lobby = lobbies.get(code);
      if (lobby && lobby.gameState === 'playing') {
        const newCoin = {
          id: Math.random().toString(36).substr(2, 9),
          x: data.x,
          y: data.y,
        };
        lobby.gameStateObj.coins.push(newCoin);
        ioRef.to(code).emit('coin_spawned', newCoin);
      }
    });
  });

  // Server tick loop
  setInterval(() => {
    for (const [code, lobby] of lobbies.entries()) {
      if (lobby.gameState === 'playing') {
        if (!lobby.gameStateObj) initGameState(lobby);
        
        // Spawn coins periodically
        if (Math.random() < 0.05 && lobby.gameStateObj.coins.length < 20) {
           const newCoin = {
             id: Math.random().toString(36).substr(2, 9),
             x: (Math.random() - 0.5) * 100, // map size 100
             y: (Math.random() - 0.5) * 100,
           };
           lobby.gameStateObj.coins.push(newCoin);
           ioRef.to(code).emit('coin_spawned', newCoin);
        }

        // Broadcast state
        ioRef.to(code).emit('game_state_update', {
          players: lobby.gameStateObj.players
        });
      }
    }
  }, 1000 / TICK_RATE);
}

function initGameState(lobby) {
  lobby.gameStateObj = {
    players: {},
    coins: []
  };
  for (const playerId of lobby.players.keys()) {
    lobby.gameStateObj.players[playerId] = {
      id: playerId,
      x: (Math.random() - 0.5) * 20,
      y: (Math.random() - 0.5) * 20,
      rotation: 0,
      health: 100,
      coins: 0
    };
  }
}
