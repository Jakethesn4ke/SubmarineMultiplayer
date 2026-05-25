import * as THREE from 'three';
import NetworkManager from '../network.js';

export default class Projectiles {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    
    // Reusable geometry/material for performance
    this.geometry = new THREE.CapsuleGeometry(0.2, 0.8, 4, 8);
    this.geometry.rotateZ(Math.PI / 2);
    this.material = new THREE.MeshStandardMaterial({ 
      color: 0xffaa00,
      emissive: 0xff5500,
      emissiveIntensity: 0.5
    });
  }

  spawn(x, y, angle, ownerId, type = 'torpedo') {
    let geo = this.geometry;
    let mat = this.material;
    
    let speed = 30;
    let damage = 15;
    let life = 3.0;

    if (type === 'mine') {
      geo = new THREE.SphereGeometry(0.5, 8, 8);
      mat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xff0000, emissiveIntensity: 0.8 });
      speed = 0;
      damage = 40;
      life = 30.0;
    } else if (type === 'depthcharge') {
      geo = new THREE.SphereGeometry(0.4, 8, 8);
      mat = new THREE.MeshStandardMaterial({ color: 0x555555, emissive: 0xff8800, emissiveIntensity: 0.5 });
      speed = 5;
      damage = 30;
      life = 5.0;
    } else if (type === 'homing') {
      mat = new THREE.MeshStandardMaterial({ color: 0x00ff00, emissive: 0x00aa00, emissiveIntensity: 0.5 });
      speed = 20;
      damage = 20;
      life = 6.0;
    } else if (type === 'twin' || type === 'spread') {
      damage = 10;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, 0);
    mesh.rotation.z = angle;
    this.scene.add(mesh);

    this.list.push({
      mesh,
      ownerId,
      speed,
      damage,
      life,
      type
    });
  }

  update(dt, players, localPlayerId, environment) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      
      if (p.life <= 0) {
        this.destroy(i);
        continue;
      }

      // Homing logic
      if (p.type === 'homing') {
        let closestDist = Infinity;
        let closestEnemy = null;
        for (const [id, sub] of players.entries()) {
          if (id !== p.ownerId && sub.health > 0) {
            const dist = p.mesh.position.distanceTo(sub.mesh.position);
            if (dist < closestDist) {
              closestDist = dist;
              closestEnemy = sub;
            }
          }
        }
        
        if (closestEnemy) {
          const dir = new THREE.Vector2(
            closestEnemy.mesh.position.x - p.mesh.position.x,
            closestEnemy.mesh.position.y - p.mesh.position.y
          ).normalize();
          
          const targetAngle = Math.atan2(dir.y, dir.x);
          
          let diff = targetAngle - p.mesh.rotation.z;
          while (diff < -Math.PI) diff += Math.PI * 2;
          while (diff > Math.PI) diff -= Math.PI * 2;
          
          p.mesh.rotation.z += diff * 2.0 * dt; // Turn speed
        }
      }

      // Move forward
      if (p.speed > 0) {
        const vx = Math.cos(p.mesh.rotation.z) * p.speed * dt;
        const vy = Math.sin(p.mesh.rotation.z) * p.speed * dt;
        p.mesh.position.x += vx;
        p.mesh.position.y += vy;
      }
      
      // Wall collision
      if (environment && environment.checkWallCollision(p.mesh.position, 0.4)) {
        if (environment.createExplosion) {
          environment.createExplosion(p.mesh.position);
        }
        this.destroy(i);
        continue;
      }

      // Flora collision
      let floraHit = false;
      if (environment && environment.checkFloraCollision) {
        floraHit = environment.checkFloraCollision(p.mesh.position, 0.4, (index) => {
          if (p.ownerId === localPlayerId) {
            const pos = environment.destroyFlora(index);
            if (pos) {
              NetworkManager.sendSpawnCoinAt(pos.x, pos.y);
            }
          }
        });
      }
      
      if (floraHit) {
        this.destroy(i);
        continue;
      }

      // Collision detection (only if it's the local player's projectile or we hit the local player)
      // To prevent double hits, only the client who got hit reports it
      let hit = false;
      const localSub = players.get(localPlayerId);
      
      if (localSub && p.ownerId !== localPlayerId) {
        const dist = p.mesh.position.distanceTo(localSub.mesh.position);
        if (dist < 1.5) { // Submarine collision radius approx 1.5
          NetworkManager.sendProjectileHit(localPlayerId, p.damage, p.ownerId);
          hit = true;
        }
      }

      if (hit) {
        // Spawn particle effect here if we had one
        this.destroy(i);
      }
    }
  }

  destroy(index) {
    const p = this.list[index];
    this.scene.remove(p.mesh);
    this.list.splice(index, 1);
  }
}
