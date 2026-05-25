import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { handleLobbyEvents, initializeLobbySystem } from './lobby.js';
import { initializeGameLoop } from './game.js';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*", // Allow all origins for dev
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(express.static('dist'));

// Initialize systems
initializeLobbySystem(io);
initializeGameLoop(io);

io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);
  
  handleLobbyEvents(io, socket);

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    // Cleanup will be handled in lobby/game logic via event listeners if needed
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
