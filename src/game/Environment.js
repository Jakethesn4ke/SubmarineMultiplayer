import * as THREE from 'three';

export default class Environment {
  constructor(scene) {
    this.scene = scene;
    this.coins = new Map();
    this.particles = [];
    
    this.walls = []; // Array of {x, y, size}
    this.flora = []; // Array of {mesh, active}
    
    // Coin Geometry/Material
    this.coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16);
    this.coinGeo.rotateX(Math.PI / 2);
    this.coinMat = new THREE.MeshStandardMaterial({ 
      color: 0xffd700,
      metalness: 1.0,
      roughness: 0.2,
      emissive: 0xaa8800,
      emissiveIntensity: 0.5
    });

    this.createCaves();
  }

  createCaves() {
    // Deep sea background plane
    const bgGeo = new THREE.PlaneGeometry(500, 500);
    const bgMat = new THREE.MeshStandardMaterial({ 
      color: 0x011a2e,
      roughness: 0.8
    });
    const bgPlane = new THREE.Mesh(bgGeo, bgMat);
    bgPlane.position.z = -10;
    this.scene.add(bgPlane);

    // Procedural cave generation using cellular automata
    const width = 40;
    const height = 40;
    const tileSize = 10;
    
    let map = [];
    for (let x = 0; x < width; x++) {
      map[x] = [];
      for (let y = 0; y < height; y++) {
        // Random noise, favor walls on edges
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          map[x][y] = 1;
        } else {
          map[x][y] = Math.random() < 0.4 ? 1 : 0;
        }
      }
    }

    // Smooth
    for (let i = 0; i < 4; i++) {
      const newMap = [];
      for (let x = 0; x < width; x++) {
        newMap[x] = [];
        for (let y = 0; y < height; y++) {
          let neighbors = 0;
          for (let nx = x - 1; nx <= x + 1; nx++) {
            for (let ny = y - 1; ny <= y + 1; ny++) {
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                if (nx !== x || ny !== y) {
                  neighbors += map[nx][ny];
                }
              } else {
                neighbors++; // edges are walls
              }
            }
          }
          if (map[x][y] === 1) {
            newMap[x][y] = neighbors >= 4 ? 1 : 0;
          } else {
            newMap[x][y] = neighbors >= 5 ? 1 : 0;
          }
        }
      }
      map = newMap;
    }

    // Clear center for spawn area
    for(let x = width/2 - 2; x <= width/2 + 2; x++) {
      for(let y = height/2 - 2; y <= height/2 + 2; y++) {
        map[x][y] = 0;
      }
    }

    // Build InstancedMesh
    const wallGeo = new THREE.BoxGeometry(tileSize, tileSize, 20);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x112233, roughness: 0.9, metalness: 0.1 });
    
    let wallCount = 0;
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (map[x][y] === 1) wallCount++;
      }
    }

    this.instancedWalls = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
    
    const dummy = new THREE.Object3D();
    let index = 0;
    
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (map[x][y] === 1) {
          const worldX = (x - width / 2) * tileSize;
          const worldY = (y - height / 2) * tileSize;
          
          dummy.position.set(worldX, worldY, -5);
          dummy.updateMatrix();
          this.instancedWalls.setMatrixAt(index, dummy.matrix);
          index++;
          
          this.walls.push({
            x: worldX,
            y: worldY,
            size: tileSize
          });
        }
      }
    }
    
    // Flora geometry
    const floraGeo = new THREE.ConeGeometry(1, 4, 8);
    floraGeo.translate(0, 2, 0); // Origin at bottom
    floraGeo.rotateX(Math.PI / 2); // Point outward
    const floraMat = new THREE.MeshStandardMaterial({ color: 0x22cc44, roughness: 0.8 });

    // Spawn flora next to walls
    for (let x = 1; x < width - 1; x++) {
      for (let y = 1; y < height - 1; y++) {
        if (map[x][y] === 0) {
          let adjWalls = 0;
          if (map[x-1][y] === 1) adjWalls++;
          if (map[x+1][y] === 1) adjWalls++;
          if (map[x][y-1] === 1) adjWalls++;
          if (map[x][y+1] === 1) adjWalls++;
          
          if (adjWalls > 0 && Math.random() < 0.4) {
            const worldX = (x - width / 2) * tileSize;
            const worldY = (y - height / 2) * tileSize;
            
            const mesh = new THREE.Mesh(floraGeo, floraMat);
            // Scatter slightly from center
            mesh.position.set(worldX + (Math.random()-0.5)*5, worldY + (Math.random()-0.5)*5, -4);
            mesh.rotation.x = (Math.random()-0.5)*0.5;
            mesh.rotation.y = (Math.random()-0.5)*0.5;
            mesh.rotation.z = Math.random() * Math.PI * 2;
            
            this.scene.add(mesh);
            this.flora.push({ mesh, active: true });
          }
        }
      }
    }
    
    this.instancedWalls.instanceMatrix.needsUpdate = true;
    this.scene.add(this.instancedWalls);
  }

  checkWallCollision(position, radius) {
    // Basic AABB / Circle collision
    for (const wall of this.walls) {
      const halfSize = wall.size / 2;
      
      // Find closest point on AABB to circle
      const clampX = Math.max(wall.x - halfSize, Math.min(position.x, wall.x + halfSize));
      const clampY = Math.max(wall.y - halfSize, Math.min(position.y, wall.y + halfSize));
      
      const dx = position.x - clampX;
      const dy = position.y - clampY;
      
      const distanceSq = (dx * dx) + (dy * dy);
      if (distanceSq < radius * radius) {
        return true; // Collision
      }
    }
    return false;
  }

  checkFloraCollision(position, radius, onHit) {
    for (let i = 0; i < this.flora.length; i++) {
      const f = this.flora[i];
      if (f.active) {
        if (f.mesh.position.distanceTo(position) < radius + 1.5) {
          onHit(i);
          return true;
        }
      }
    }
    return false;
  }

  destroyFlora(index) {
    const f = this.flora[index];
    if (f && f.active) {
      f.active = false;
      this.scene.remove(f.mesh);
      this.createExplosion(f.mesh.position);
      return { x: f.mesh.position.x, y: f.mesh.position.y };
    }
    return null;
  }

  spawnCoin(data) {
    if (this.coins.has(data.id)) return;

    const mesh = new THREE.Mesh(this.coinGeo, this.coinMat);
    mesh.position.set(data.x, data.y, 0);
    this.scene.add(mesh);
    this.coins.set(data.id, mesh);
  }

  removeCoin(id) {
    const mesh = this.coins.get(id);
    if (mesh) {
      this.scene.remove(mesh);
      this.coins.delete(id);
    }
  }

  checkCoinCollisions(localSub, onCollect) {
    for (const [id, mesh] of this.coins.entries()) {
      if (localSub.mesh.position.distanceTo(mesh.position) < 2.0) {
        onCollect(id);
      }
    }
  }

  createExplosion(position) {
    // Simple particle burst
    const particleGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const particleMat = new THREE.MeshBasicMaterial({ color: 0xff5500 });
    
    for (let i = 0; i < 20; i++) {
      const p = new THREE.Mesh(particleGeo, particleMat);
      p.position.copy(position);
      
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 10
      );
      
      this.scene.add(p);
      this.particles.push({ mesh: p, velocity, life: 1.0 });
    }
  }

  update(dt) {
    // Rotate coins
    for (const mesh of this.coins.values()) {
      mesh.rotation.z += dt * 2;
      mesh.rotation.y += dt;
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.mesh.scale.setScalar(p.life);
    }
  }
}
