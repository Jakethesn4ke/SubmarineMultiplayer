export const lobbies = new Map(); // code -> lobby state
export const socketToLobby = new Map(); // socket.id -> code

let ioRef;

export function initializeLobbySystem(io) {
  ioRef = io;
}

function generateLobbyCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  } while (lobbies.has(code));
  return code;
}

export function handleLobbyEvents(io, socket) {
  
  socket.on('create_lobby', () => {
    // Leave current lobby if any
    leaveCurrentLobby(socket);

    const code = generateLobbyCode();
    lobbies.set(code, {
      code,
      host: socket.id,
      players: new Map([[socket.id, { id: socket.id, ready: false }]]),
      gameState: 'lobby' // 'lobby', 'playing'
    });
    
    socket.join(code);
    socketToLobby.set(socket.id, code);
    
    socket.emit('lobby_created', { code });
    broadcastLobbyUpdate(code);
  });

  socket.on('join_lobby', (code) => {
    code = code.toUpperCase();
    if (!lobbies.has(code)) {
      socket.emit('lobby_error', { message: 'Lobby not found' });
      return;
    }
    
    const lobby = lobbies.get(code);
    if (lobby.gameState !== 'lobby') {
      socket.emit('lobby_error', { message: 'Game already in progress' });
      return;
    }

    if (lobby.players.size >= 8) {
      socket.emit('lobby_error', { message: 'Lobby is full' });
      return;
    }

    leaveCurrentLobby(socket);

    lobby.players.set(socket.id, { id: socket.id, ready: false });
    socket.join(code);
    socketToLobby.set(socket.id, code);

    socket.emit('lobby_joined', { code });
    broadcastLobbyUpdate(code);
  });

  socket.on('leave_lobby', () => {
    leaveCurrentLobby(socket);
  });

  socket.on('disconnect', () => {
    leaveCurrentLobby(socket);
  });

  socket.on('start_game', () => {
    const code = socketToLobby.get(socket.id);
    if (!code) return;
    const lobby = lobbies.get(code);
    if (lobby && lobby.host === socket.id && lobby.gameState === 'lobby') {
      lobby.gameState = 'playing';
      // Initialize game state logic will be handled by game.js via an event or direct call
      io.to(code).emit('game_started');
    }
  });
}

function leaveCurrentLobby(socket) {
  const code = socketToLobby.get(socket.id);
  if (code) {
    const lobby = lobbies.get(code);
    if (lobby) {
      lobby.players.delete(socket.id);
      socket.leave(code);
      socketToLobby.delete(socket.id);

      if (lobby.players.size === 0) {
        lobbies.delete(code);
      } else {
        // Reassign host if host left
        if (lobby.host === socket.id) {
          lobby.host = Array.from(lobby.players.keys())[0];
        }
        broadcastLobbyUpdate(code);
      }
    }
  }
}

export function broadcastLobbyUpdate(code) {
  const lobby = lobbies.get(code);
  if (lobby && ioRef) {
    const playersArr = Array.from(lobby.players.values());
    ioRef.to(code).emit('lobby_update', {
      players: playersArr,
      host: lobby.host
    });
  }
}
