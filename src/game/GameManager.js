import * as THREE from 'three';
import NetworkManager from '../network.js';
import UIManager from '../ui/UIManager.js';
import Submarine from './Submarine.js';
import Projectiles from './Projectiles.js';
import Environment from './Environment.js';

class GameManager {
  constructor() {
    this.isPlaying = false;
    this.players = new Map(); // socket.id -> Submarine instance
    this.localPlayerId = null;
    
    // Inputs
    this.keys = { w: false, a: false, s: false, d: false };
    this.mouse = new THREE.Vector2();
    this.isMouseDown = false;
    
    this.lastTime = 0;
  }

  initGame() {
    this.isPlaying = true;
    this.localPlayerId = NetworkManager.socket.id;

    // Three.js Setup
    const canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setClearColor(0x020a14); // Deep sea dark blue

    // Orthographic Camera for 2.5D look
    const aspect = window.innerWidth / window.innerHeight;
    const frustumSize = 40;
    this.camera = new THREE.OrthographicCamera(
      frustumSize * aspect / -2, frustumSize * aspect / 2,
      frustumSize / 2, frustumSize / -2,
      1, 1000
    );
    this.camera.position.set(0, 0, 50);

    // Minimap Context
    this.minimapCanvas = document.getElementById('minimap');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;

    this.scene = new THREE.Scene();
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0x00f0ff, 0.8);
    dirLight.position.set(10, 20, 30);
    this.scene.add(dirLight);

    // Managers
    this.environment = new Environment(this.scene);
    this.projectiles = new Projectiles(this.scene);

    this.setupInputs();
    this.setupResize();
    this.setupUpgrades();

    // Start Loop
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.animate(t));
  }

  setupInputs() {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (this.keys.hasOwnProperty(key)) this.keys[key] = true;
    });
    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      if (this.keys.hasOwnProperty(key)) this.keys[key] = false;
    });

    window.addEventListener('mousemove', (e) => {
      // Normalize mouse coordinates for orthographic camera raycasting
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    window.addEventListener('mousedown', (e) => {
      if (e.target.tagName !== 'CANVAS') return; // Don't fire if clicking UI
      this.isMouseDown = true;
      
      const localSub = this.players.get(this.localPlayerId);
      if (localSub) {
        const now = performance.now() / 1000;
        if (now - localSub.lastShotTime > (localSub.shootCooldown / localSub.fireRateMult)) {
          localSub.shoot(this.mouse, this.camera);
          localSub.lastShotTime = now;
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.isMouseDown = false;
    });
  }
  
  setupUpgrades() {
    window.addEventListener('buy_upgrade', (e) => {
      const type = e.detail;
      NetworkManager.sendBuyUpgrade(type);
    });
  }

  setupResize() {
    window.addEventListener('resize', () => {
      if (!this.camera || !this.renderer) return;
      const aspect = window.innerWidth / window.innerHeight;
      const frustumSize = 40;
      this.camera.left = frustumSize * aspect / -2;
      this.camera.right = frustumSize * aspect / 2;
      this.camera.top = frustumSize / 2;
      this.camera.bottom = frustumSize / -2;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  updateStateFromServer(serverPlayers) {
    // Add/Update players
    for (const id in serverPlayers) {
      const sData = serverPlayers[id];
      if (!this.players.has(id)) {
        const isLocal = id === this.localPlayerId;
        const sub = new Submarine(this.scene, isLocal);
        sub.setPosition(sData.x, sData.y, sData.rotation);
        sub.health = sData.health;
        sub.coins = sData.coins || 0;
        this.players.set(id, sub);
        
        if (isLocal) {
          UIManager.updateHealth(sub.health, sub.maxHealth);
          UIManager.updateCoins(sub.coins);
        }
      } else {
        // Only update remote players directly from server state
        if (id !== this.localPlayerId) {
          const sub = this.players.get(id);
          sub.targetPosition.set(sData.x, sData.y, 0);
          sub.targetRotation = sData.rotation;
          sub.health = sData.health;
        }
      }
    }

    // Remove disconnected players
    for (const [id, sub] of this.players.entries()) {
      if (!serverPlayers[id]) {
        sub.destroy(this.scene);
        this.players.delete(id);
      }
    }
  }

  spawnProjectile(data) {
    this.projectiles.spawn(data.x, data.y, data.angle, data.ownerId, data.type);
  }

  handlePlayerHit(data) {
    const sub = this.players.get(data.targetId);
    if (sub) {
      sub.health = data.newHealth;
      // Optional: spawn hit particles
      
      if (data.targetId === this.localPlayerId) {
        UIManager.updateHealth(sub.health, sub.maxHealth);
      }
    }
  }
  
  handlePlayerDeath(targetId) {
    const sub = this.players.get(targetId);
    if (sub) {
      // Create big explosion
      this.environment.createExplosion(sub.mesh.position);
      sub.destroy(this.scene);
      this.players.delete(targetId);
      
      if (targetId === this.localPlayerId) {
        this.isPlaying = false;
        UIManager.showDeathScreen();
      }
    }
  }

  handleUpgradeSuccess(type, newCoins) {
    const localSub = this.players.get(this.localPlayerId);
    if (localSub) {
      localSub.coins = newCoins;
      UIManager.updateCoins(newCoins);
      localSub.applyUpgrade(type);
    }
  }

  handleCoinsRewarded(totalCoins) {
    const localSub = this.players.get(this.localPlayerId);
    if (localSub) {
      localSub.coins = totalCoins;
      UIManager.updateCoins(totalCoins);
    }
  }

  spawnCoin(data) {
    this.environment.spawnCoin(data);
  }

  removeCoin(coinId) {
    this.environment.removeCoin(coinId);
  }

  animate(time) {
    if (!this.isPlaying) return;
    requestAnimationFrame((t) => this.animate(t));

    const dt = (time - this.lastTime) / 1000;
    this.lastTime = time;

    const localSub = this.players.get(this.localPlayerId);
    
    // Update local player
    if (localSub) {
      localSub.updateLocal(dt, this.keys, this.mouse, this.camera, this.isMouseDown, this.environment);
      
      // Camera follow
      this.camera.position.x = localSub.mesh.position.x;
      this.camera.position.y = localSub.mesh.position.y;

      // Send state to server
      NetworkManager.sendPlayerUpdate({
        x: localSub.mesh.position.x,
        y: localSub.mesh.position.y,
        rotation: localSub.mesh.rotation.z
      });

      // Coin collision
      this.environment.checkCoinCollisions(localSub, (coinId) => {
        NetworkManager.sendCoinCollect(coinId);
      });
    }

    // Update remote players (interpolation)
    for (const [id, sub] of this.players.entries()) {
      if (id !== this.localPlayerId) {
        sub.updateRemote(dt);
      }
    }

    // Update Projectiles
    this.projectiles.update(dt, this.players, this.localPlayerId, this.environment);

    // Update Environment
    this.environment.update(dt);

    // Render 3D
    this.renderer.render(this.scene, this.camera);
    
    // Render Minimap
    this.drawMinimap();
  }

  drawMinimap() {
    if (!this.minimapCtx) return;
    
    const ctx = this.minimapCtx;
    const width = this.minimapCanvas.width;
    const height = this.minimapCanvas.height;
    
    // Clear
    ctx.clearRect(0, 0, width, height);
    
    // Map bounds
    const mapSize = 400; // Match environment width * tileSize
    const scale = width / mapSize;
    
    ctx.save();
    // Center map on player, or just draw whole map
    // Let's draw whole map
    ctx.translate(width/2, height/2);
    
    // Draw walls
    ctx.fillStyle = '#334455';
    for (const wall of this.environment.walls) {
      ctx.fillRect(wall.x * scale - (wall.size/2)*scale, -wall.y * scale - (wall.size/2)*scale, wall.size*scale, wall.size*scale);
    }
    
    // Draw players
    for (const [id, sub] of this.players.entries()) {
      ctx.beginPath();
      ctx.arc(sub.mesh.position.x * scale, -sub.mesh.position.y * scale, 3, 0, Math.PI * 2);
      ctx.fillStyle = id === this.localPlayerId ? '#00f0ff' : '#ff2a2a';
      ctx.fill();
    }
    ctx.restore();
  }
}

export default new GameManager();
