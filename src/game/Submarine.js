import * as THREE from 'three';
import NetworkManager from '../network.js';
import UIManager from '../ui/UIManager.js';

export default class Submarine {
  constructor(scene, isLocal) {
    this.isLocal = isLocal;
    this.maxHealth = 100;
    this.health = 100;
    this.healthMult = 1.0;
    this.coins = 0;
    
    // Upgrades
    this.speedMult = 1.0;
    this.fireRateMult = 1.0;
    this.currentWeapon = 'default';
    
    // Movement
    this.speed = 10;
    this.turnSpeed = 3;
    this.depth = 1; // Used for visuals/logic
    
    // Shooting
    this.lastShotTime = 0;
    this.shootCooldown = 1.0; // seconds

    // Interpolation for remote players
    this.targetPosition = new THREE.Vector3();
    this.targetRotation = 0;

    this.createMesh(scene);
  }

  createMesh(scene) {
    this.mesh = new THREE.Group();

    // Main Hull (Capsule)
    const hullGeo = new THREE.CapsuleGeometry(0.8, 2, 8, 16);
    hullGeo.rotateZ(Math.PI / 2); // align with X axis
    
    const hullMat = new THREE.MeshStandardMaterial({ 
      color: this.isLocal ? 0x00f0ff : 0xff2a2a,
      metalness: 0.8,
      roughness: 0.2
    });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    this.mesh.add(hull);

    // Conning Tower
    const towerGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.8, 16);
    const tower = new THREE.Mesh(towerGeo, hullMat);
    tower.position.set(0, 0, 0.6);
    tower.rotation.x = Math.PI / 2;
    this.mesh.add(tower);
    
    // Propeller
    const propGeo = new THREE.BoxGeometry(0.1, 1.2, 0.2);
    const propMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
    this.propeller = new THREE.Mesh(propGeo, propMat);
    this.propeller.position.set(-1.8, 0, 0);
    this.mesh.add(this.propeller);

    scene.add(this.mesh);
  }

  setPosition(x, y, rotation) {
    this.mesh.position.set(x, y, 0);
    this.mesh.rotation.z = rotation;
    this.targetPosition.set(x, y, 0);
    this.targetRotation = rotation;
  }

  updateLocal(dt, keys, mouseNorm, camera, isMouseDown, environment) {
    const oldX = this.mesh.position.x;
    const oldY = this.mesh.position.y;

    // Movement
    if (keys.w) {
      this.mesh.translateOnAxis(new THREE.Vector3(1, 0, 0), this.speed * this.speedMult * dt);
      this.propeller.rotation.x += 10 * dt;
    }
    if (keys.s) {
      this.mesh.translateOnAxis(new THREE.Vector3(1, 0, 0), -this.speed * 0.5 * this.speedMult * dt);
      this.propeller.rotation.x -= 5 * dt;
    }
    
    // Check wall collision
    if (environment && environment.checkWallCollision(this.mesh.position, 1.0)) {
      this.mesh.position.set(oldX, oldY, 0); // Revert movement
    }

    if (keys.a) {
      this.mesh.rotation.z += this.turnSpeed * dt;
    }
    if (keys.d) {
      this.mesh.rotation.z -= this.turnSpeed * dt;
    }

    // Aiming & Shooting
    if (isMouseDown) {
      const now = performance.now() / 1000;
      if (now - this.lastShotTime > (this.shootCooldown / this.fireRateMult)) {
        this.shoot(mouseNorm, camera);
        this.lastShotTime = now;
      }
    }
  }

  updateRemote(dt) {
    // Interpolate position
    this.mesh.position.lerp(this.targetPosition, 10 * dt);
    
    // Interpolate rotation (shortest path)
    let diff = this.targetRotation - this.mesh.rotation.z;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    this.mesh.rotation.z += diff * 10 * dt;
    
    // Spin propeller if moving
    if (this.mesh.position.distanceTo(this.targetPosition) > 0.1) {
      this.propeller.rotation.x += 10 * dt;
    }
  }

  shoot(mouseNorm, camera) {
    const angle = this.mesh.rotation.z;
    const spawnDist = 2.0;

    switch (this.currentWeapon) {
      case 'twin': {
        const offset = 0.8;
        const x1 = this.mesh.position.x + Math.cos(angle) * spawnDist + Math.cos(angle + Math.PI/2) * offset;
        const y1 = this.mesh.position.y + Math.sin(angle) * spawnDist + Math.sin(angle + Math.PI/2) * offset;
        NetworkManager.sendProjectileSpawn({ x: x1, y: y1, angle: angle, type: 'twin' });
        
        const x2 = this.mesh.position.x + Math.cos(angle) * spawnDist + Math.cos(angle - Math.PI/2) * offset;
        const y2 = this.mesh.position.y + Math.sin(angle) * spawnDist + Math.sin(angle - Math.PI/2) * offset;
        NetworkManager.sendProjectileSpawn({ x: x2, y: y2, angle: angle, type: 'twin' });
        break;
      }
      case 'spread': {
        const spawnX = this.mesh.position.x + Math.cos(angle) * spawnDist;
        const spawnY = this.mesh.position.y + Math.sin(angle) * spawnDist;
        NetworkManager.sendProjectileSpawn({ x: spawnX, y: spawnY, angle: angle, type: 'spread' });
        NetworkManager.sendProjectileSpawn({ x: spawnX, y: spawnY, angle: angle + 0.3, type: 'spread' });
        NetworkManager.sendProjectileSpawn({ x: spawnX, y: spawnY, angle: angle - 0.3, type: 'spread' });
        break;
      }
      case 'mine': {
        const spawnX = this.mesh.position.x - Math.cos(angle) * spawnDist; // Drop behind
        const spawnY = this.mesh.position.y - Math.sin(angle) * spawnDist;
        NetworkManager.sendProjectileSpawn({ x: spawnX, y: spawnY, angle: angle, type: 'mine' });
        break;
      }
      case 'depthcharge':
      case 'homing': {
        const spawnX = this.mesh.position.x + Math.cos(angle) * spawnDist;
        const spawnY = this.mesh.position.y + Math.sin(angle) * spawnDist;
        NetworkManager.sendProjectileSpawn({ x: spawnX, y: spawnY, angle: angle, type: this.currentWeapon });
        break;
      }
      default: {
        const spawnX = this.mesh.position.x + Math.cos(angle) * spawnDist;
        const spawnY = this.mesh.position.y + Math.sin(angle) * spawnDist;
        NetworkManager.sendProjectileSpawn({ x: spawnX, y: spawnY, angle: angle, type: 'torpedo' });
        break;
      }
    }
  }

  applyUpgrade(type) {
    if (type === 'health') {
      this.healthMult += 0.5;
      this.health = this.maxHealth * this.healthMult;
      if (this.isLocal) {
        UIManager.updateHealth(this.health, this.maxHealth * this.healthMult);
      }
    } else if (type === 'speed') {
      this.speedMult += 0.2;
    } else if (type === 'firerate') {
      this.fireRateMult += 0.3;
    } else {
      // Weapon upgrade
      this.currentWeapon = type;
    }
  }

  destroy(scene) {
    scene.remove(this.mesh);
  }
}
