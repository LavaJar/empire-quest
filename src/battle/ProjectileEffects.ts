// Projectile Trail and Impact Effect System
// Renders visible trebuchet stones, arrows, and flaming projectiles in flight
// plus impact-specific dust, debris, and fire effects.

import * as THREE from 'three';

// ─── Data Types ────────────────────────────────────────────────────────────

export type ProjectileType = 'stone' | 'arrow' | 'flaming_stone' | 'flaming_arrow';

export interface Projectile {
  id: string;
  type: ProjectileType;
  startPosition: THREE.Vector3;
  targetPosition: THREE.Vector3;
  currentProgress: number; // 0-1 along the arc
  speed: number; // units per second along the arc
  arcHeight: number; // peak height above the straight-line midpoint
  mesh: THREE.Group;
  trailMeshes: THREE.Points[];
  isFlaming: boolean;
  smokeTrail: THREE.Points | null;
}

export interface ImpactEffect {
  id: string;
  position: THREE.Vector3;
  type: 'stone_impact' | 'arrow_impact' | 'fire_impact';
  debrisMeshes: THREE.Mesh[];
  dustClouds: THREE.Points[];
  life: number;
  maxLife: number;
}

// ─── Color Presets ─────────────────────────────────────────────────────────

const STONE_COLOR = 0x6B6B6B;
const ARROW_SHAFT_COLOR = 0x8B6914;
const ARROW_HEAD_COLOR = 0x888888;
const FLAME_EMISSIVE = 0xFF6600;
const FLAME_COLOR = 0xFFAA33;
const SMOKE_COLOR = 0x555555;
const DUST_COLOR = 0x998877;
const DEBRIS_COLORS = [0x6B6B6B, 0x7a7570, 0x8b8680, 0x5c5750, 0x4a4540];
const WOOD_SPLINTER_COLORS = [0x8B6914, 0x7a5c10, 0x9a7a20, 0x6b5010];
const FIRE_PARTICLE_COLORS = [0xFF4400, 0xFF6600, 0xFF8800, 0xFFAA00, 0xFFCC00];
const BLACKENED_GROUND_COLOR = 0x2a2520;

// ─── Projectile Effect System ──────────────────────────────────────────────

export class ProjectileEffectSystem {
  private projectiles: Map<string, Projectile> = new Map();
  private impacts: ImpactEffect[] = [];

  // Three.js groups for scene organisation
  private projectileGroup: THREE.Group;
  private trailGroup: THREE.Group;
  private impactGroup: THREE.Group;

  // ID counters
  private projectileIdCounter = 0;
  private impactIdCounter = 0;

  // Configuration
  private readonly TRAIL_INTERVAL = 0.08; // seconds between trail spawns
  private readonly TRAIL_LIFETIME = 1.2; // seconds a trail sprite lives
  private readonly IMPACT_LIFETIME = 2.5; // seconds an impact effect persists
  private readonly MAX_TRAILS_PER_PROJECTILE = 30;

  constructor(parentGroup: THREE.Group) {
    this.projectileGroup = new THREE.Group();
    this.projectileGroup.name = 'projectile-effects-projectiles';
    this.trailGroup = new THREE.Group();
    this.trailGroup.name = 'projectile-effects-trails';
    this.impactGroup = new THREE.Group();
    this.impactGroup.name = 'projectile-effects-impacts';

    parentGroup.add(this.projectileGroup);
    parentGroup.add(this.trailGroup);
    parentGroup.add(this.impactGroup);
  }

  // ─── Projectile Creation ────────────────────────────────────────────────

  /**
   * Fire a projectile from start to target along a parabolic arc.
   * @param type  Projectile type (stone, arrow, flaming_stone, flaming_arrow)
   * @param start World-space launch position
   * @param target World-space impact position
   * @param arcHeight Peak arc height above the midpoint (default 15)
   * @returns The created Projectile
   */
  public fireProjectile(
    type: ProjectileType,
    start: THREE.Vector3,
    target: THREE.Vector3,
    arcHeight: number = 15
  ): Projectile {
    const id = `proj-${this.projectileIdCounter++}`;
    const isFlaming = type === 'flaming_stone' || type === 'flaming_arrow';

    // Create the projectile mesh based on type
    const mesh = this.createProjectileMesh(type);
    mesh.position.copy(start);
    this.projectileGroup.add(mesh);

    // Determine speed based on distance and type
    const distance = start.distanceTo(target);
    const speed = this.calculateSpeed(type, distance);

    const projectile: Projectile = {
      id,
      type,
      startPosition: start.clone(),
      targetPosition: target.clone(),
      currentProgress: 0,
      speed,
      arcHeight,
      mesh,
      trailMeshes: [],
      isFlaming,
      smokeTrail: null,
    };

    this.projectiles.set(id, projectile);
    return projectile;
  }

  /**
   * Calculate appropriate flight speed for a projectile type and distance.
   */
  private calculateSpeed(type: ProjectileType, distance: number): number {
    const baseSpeed = distance / 3.5; // ~3.5 seconds of flight for typical distance
    if (type === 'arrow' || type === 'flaming_arrow') {
      return baseSpeed * 1.5; // Arrows fly faster
    }
    return baseSpeed;
  }

  /**
   * Create the 3D mesh for a projectile type.
   */
  private createProjectileMesh(type: ProjectileType): THREE.Group {
    const group = new THREE.Group();

    if (type === 'arrow' || type === 'flaming_arrow') {
      // Shaft: thin cylinder
      const shaftGeometry = new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6);
      const shaftMaterial = new THREE.MeshStandardMaterial({
        color: ARROW_SHAFT_COLOR,
        roughness: 0.8,
        metalness: 0.1,
      });
      const shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
      shaft.rotation.z = Math.PI / 2; // Point along +X
      shaft.castShadow = true;
      group.add(shaft);

      // Arrowhead: small cone at the tip
      const headGeometry = new THREE.ConeGeometry(0.1, 0.3, 6);
      const headMaterial = new THREE.MeshStandardMaterial({
        color: ARROW_HEAD_COLOR,
        roughness: 0.4,
        metalness: 0.6,
      });
      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.rotation.z = -Math.PI / 2; // Point along +X
      head.position.x = 0.75;
      head.castShadow = true;
      group.add(head);

      // Fletching: two small planes at the tail
      const fletchGeometry = new THREE.PlaneGeometry(0.25, 0.15);
      const fletchMaterial = new THREE.MeshStandardMaterial({
        color: 0xcccccc,
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      const fletch1 = new THREE.Mesh(fletchGeometry, fletchMaterial);
      fletch1.position.x = -0.6;
      fletch1.position.y = 0.08;
      fletch1.rotation.z = 0.3;
      group.add(fletch1);

      const fletch2 = new THREE.Mesh(fletchGeometry, fletchMaterial);
      fletch2.position.x = -0.6;
      fletch2.position.y = -0.08;
      fletch2.rotation.z = -0.3;
      group.add(fletch2);

      if (type === 'flaming_arrow') {
        this.addFlameEffect(group, 0.65);
      }
    } else {
      // Stone or flaming_stone: small dodecahedron
      const stoneGeometry = new THREE.DodecahedronGeometry(0.25, 0);
      const stoneMaterial = new THREE.MeshStandardMaterial({
        color: STONE_COLOR,
        roughness: 0.9,
        metalness: 0.05,
      });
      const stone = new THREE.Mesh(stoneGeometry, stoneMaterial);
      stone.castShadow = true;
      group.add(stone);

      if (type === 'flaming_stone') {
        this.addFlameEffect(group, 0);
      }
    }

    return group;
  }

  /**
   * Add a flame glow effect to a projectile group.
   * @param offset Distance from center along +X where flames appear
   */
  private addFlameEffect(group: THREE.Group, offset: number): void {
    // Inner glow sphere
    const glowGeometry = new THREE.SphereGeometry(0.35, 8, 8);
    const glowMaterial = new THREE.MeshStandardMaterial({
      color: FLAME_COLOR,
      emissive: FLAME_EMISSIVE,
      emissiveIntensity: 2.0,
      transparent: true,
      opacity: 0.85,
      roughness: 1.0,
      metalness: 0.0,
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    glow.position.x = offset;
    glow.name = 'flame-glow';
    group.add(glow);

    // Outer glow (larger, more transparent)
    const outerGlowGeometry = new THREE.SphereGeometry(0.55, 8, 8);
    const outerGlowMaterial = new THREE.MeshBasicMaterial({
      color: 0xFF4400,
      transparent: true,
      opacity: 0.25,
    });
    const outerGlow = new THREE.Mesh(outerGlowGeometry, outerGlowMaterial);
    outerGlow.position.x = offset;
    outerGlow.name = 'flame-outer-glow';
    group.add(outerGlow);

    // Point light for nearby illumination
    const flameLight = new THREE.PointLight(0xFF6600, 1.5, 6);
    flameLight.position.x = offset;
    flameLight.name = 'flame-light';
    group.add(flameLight);
  }

  // ─── Animation Update ───────────────────────────────────────────────────

  /**
   * Advance all projectiles along their parabolic arcs and update trails.
   * Call this each frame with the elapsed delta time.
   */
  public update(delta: number): void {
    // Update projectiles
    for (const [id, proj] of this.projectiles.entries()) {
      this.updateProjectile(proj, delta);
    }

    // Remove finished projectiles
    for (const [id, proj] of this.projectiles.entries()) {
      if (proj.currentProgress >= 1.0) {
        this.removeProjectile(id);
      }
    }

    // Update trail particles (fade and remove expired)
    this.updateTrails(delta);

    // Update impact effects
    this.updateImpacts(delta);
  }

  /**
   * Advance a single projectile along its parabolic arc.
   */
  private updateProjectile(proj: Projectile, delta: number): void {
    // Advance progress
    const distance = proj.startPosition.distanceTo(proj.targetPosition);
    const progressDelta = (proj.speed * delta) / distance;
    proj.currentProgress = Math.min(1.0, proj.currentProgress + progressDelta);

    // Calculate position along parabolic arc
    const t = proj.currentProgress;
    const pos = this.getParabolicPosition(
      proj.startPosition,
      proj.targetPosition,
      proj.arcHeight,
      t
    );

    // Orient projectile along the flight direction
    this.orientProjectile(proj, t);

    // Update mesh position
    proj.mesh.position.copy(pos);

    // Rotate stone projectiles for tumbling effect
    if (proj.type === 'stone' || proj.type === 'flaming_stone') {
      proj.mesh.rotation.x += delta * 3.0;
      proj.mesh.rotation.z += delta * 2.0;
    }

    // Animate flame glow pulsation
    if (proj.isFlaming) {
      this.animateFlameGlow(proj, delta);
    }

    // Spawn trail particles
    this.spawnTrailParticle(proj, pos, delta);
  }

  /**
   * Get the position along a parabolic arc at progress t (0-1).
   * The arc peaks at t=0.5 with height arcHeight above the midpoint.
   */
  private getParabolicPosition(
    start: THREE.Vector3,
    target: THREE.Vector3,
    arcHeight: number,
    t: number
  ): THREE.Vector3 {
    // Linear interpolation for x and z
    const x = start.x + (target.x - start.x) * t;
    const z = start.z + (target.z - start.z) * t;

    // Parabolic y: starts at start.y, peaks at midpoint + arcHeight, ends at target.y
    const midY = (start.y + target.y) / 2;
    const peakY = midY + arcHeight;

    // Parabola: y = start.y + (target.y - start.y)*t + 4*(peakY - midY)*t*(1-t)
    const y = start.y + (target.y - start.y) * t + 4 * (peakY - midY) * t * (1 - t);

    return new THREE.Vector3(x, y, z);
  }

  /**
   * Orient the projectile mesh to point along the flight tangent.
   */
  private orientProjectile(proj: Projectile, t: number): void {
    // Sample a slightly-ahead point for tangent direction
    const aheadT = Math.min(1.0, t + 0.01);
    const currentPos = this.getParabolicPosition(
      proj.startPosition,
      proj.targetPosition,
      proj.arcHeight,
      t
    );
    const aheadPos = this.getParabolicPosition(
      proj.startPosition,
      proj.targetPosition,
      proj.arcHeight,
      aheadT
    );

    const direction = new THREE.Vector3().subVectors(aheadPos, currentPos).normalize();

    // Create a quaternion that rotates +X to the direction
    const lookTarget = currentPos.clone().add(direction);
    proj.mesh.lookAt(lookTarget);

    // For arrows, the mesh is oriented along +X, so we need to rotate 90° around Y
    if (proj.type === 'arrow' || proj.type === 'flaming_arrow') {
      proj.mesh.rotateY(Math.PI / 2);
    }
  }

  /**
   * Animate the flame glow on a flaming projectile.
   */
  private animateFlameGlow(proj: Projectile, _delta: number): void {
    const time = performance.now() * 0.005;

    proj.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.name === 'flame-glow') {
          // Pulsate scale and emissive intensity
          const pulse = 0.85 + Math.sin(time) * 0.15;
          child.scale.setScalar(pulse);
          const mat = child.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = 1.5 + Math.sin(time * 1.3) * 0.8;
        }
        if (child.name === 'flame-outer-glow') {
          const pulse = 0.9 + Math.sin(time * 0.8 + 1.0) * 0.1;
          child.scale.setScalar(pulse);
        }
        if (child.name === 'flame-light') {
          // This is a PointLight, not a Mesh — skip
        }
      }
      if (child instanceof THREE.PointLight) {
        child.intensity = 1.2 + Math.sin(time * 1.5) * 0.6;
      }
    });
  }

  /**
   * Spawn trail particles behind a projectile.
   */
  private spawnTrailParticle(proj: Projectile, position: THREE.Vector3, delta: number): void {
    if (proj.trailMeshes.length >= this.MAX_TRAILS_PER_PROJECTILE) return;

    // Accumulate time for interval-based spawning
    const lastSpawn = proj.trailMeshes.length > 0
      ? proj.trailMeshes[proj.trailMeshes.length - 1].userData.spawnTime ?? 0
      : 0;
    const now = performance.now() * 0.001;

    if (now - lastSpawn < this.TRAIL_INTERVAL) return;

    const particleCount = proj.isFlaming ? 8 : 4;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 4);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const spread = proj.isFlaming ? 0.4 : 0.2;
      positions[i * 3] = position.x + (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = position.y + (Math.random() - 0.5) * spread;
      positions[i * 3 + 2] = position.z + (Math.random() - 0.5) * spread;

      if (proj.isFlaming) {
        // Smoke: dark grey with varying alpha
        colors[i * 4] = 0.3;
        colors[i * 4 + 1] = 0.25;
        colors[i * 4 + 2] = 0.2;
        colors[i * 4 + 3] = 0.5 + Math.random() * 0.3;
        sizes[i] = 0.5 + Math.random() * 0.8;
      } else {
        // Dust: warm brownish with varying alpha
        colors[i * 4] = 0.7;
        colors[i * 4 + 1] = 0.6;
        colors[i * 4 + 2] = 0.5;
        colors[i * 4 + 3] = 0.3 + Math.random() * 0.3;
        sizes[i] = 0.3 + Math.random() * 0.4;
      }
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.PointsMaterial({
      size: proj.isFlaming ? 0.6 : 0.35,
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geometry, material);
    points.userData.spawnTime = now;
    points.userData.birthTime = now;
    this.trailGroup.add(points);
    proj.trailMeshes.push(points);
  }

  /**
   * Fade out all trail particles and remove expired ones.
   */
  private updateTrails(delta: number): void {
    const now = performance.now() * 0.001;

    // Collect all trails from all projectiles
    const allTrails: THREE.Points[] = [];
    for (const proj of this.projectiles.values()) {
      allTrails.push(...proj.trailMeshes);
    }

    for (let i = allTrails.length - 1; i >= 0; i--) {
      const trail = allTrails[i];
      const birthTime = trail.userData.birthTime ?? now;
      const age = now - birthTime;

      if (age >= this.TRAIL_LIFETIME) {
        // Remove expired trail
        this.trailGroup.remove(trail);
        trail.geometry.dispose();
        (trail.material as THREE.PointsMaterial).dispose();

        // Remove from parent projectile's list
        for (const proj of this.projectiles.values()) {
          const idx = proj.trailMeshes.indexOf(trail);
          if (idx >= 0) {
            proj.trailMeshes.splice(idx, 1);
          }
        }
        continue;
      }

      // Fade out based on age
      const fadeRatio = 1.0 - age / this.TRAIL_LIFETIME;
      const material = trail.material as THREE.PointsMaterial;
      material.opacity = fadeRatio * 0.6;

      // Slight upward drift for smoke/dust
      const positions = trail.geometry.attributes.position.array as Float32Array;
      for (let j = 0; j < positions.length; j += 3) {
        positions[j + 1] += delta * (trail.userData.isFlaming ? 0.5 : 0.2);
      }
      trail.geometry.attributes.position.needsUpdate = true;
    }
  }

  // ─── Impact Effects ─────────────────────────────────────────────────────

  /**
   * Trigger an impact effect at the projectile's target position.
   * Spawns type-appropriate debris, dust, and fire effects.
   */
  public triggerImpact(projectile: Projectile): ImpactEffect {
    const id = `impact-${this.impactIdCounter++}`;
    const position = projectile.targetPosition.clone();

    // Determine impact type from projectile type
    let impactType: ImpactEffect['type'];
    if (projectile.isFlaming) {
      impactType = 'fire_impact';
    } else if (projectile.type === 'arrow' || projectile.type === 'flaming_arrow') {
      impactType = 'arrow_impact';
    } else {
      impactType = 'stone_impact';
    }

    const debrisMeshes: THREE.Mesh[] = [];
    const dustClouds: THREE.Points[] = [];

    // Spawn impact-specific effects
    switch (impactType) {
      case 'stone_impact':
        this.spawnStoneImpact(position, debrisMeshes, dustClouds);
        break;
      case 'arrow_impact':
        this.spawnArrowImpact(position, debrisMeshes, dustClouds);
        break;
      case 'fire_impact':
        this.spawnFireImpact(position, debrisMeshes, dustClouds);
        break;
    }

    const effect: ImpactEffect = {
      id,
      position: position.clone(),
      type: impactType,
      debrisMeshes,
      dustClouds,
      life: this.IMPACT_LIFETIME,
      maxLife: this.IMPACT_LIFETIME,
    };

    this.impacts.push(effect);
    return effect;
  }

  /**
   * Stone impact: scattered debris chunks + dust cloud puff.
   */
  private spawnStoneImpact(
    position: THREE.Vector3,
    debrisMeshes: THREE.Mesh[],
    dustClouds: THREE.Points[]
  ): void {
    // Scattered debris chunks (irregular dodecahedrons)
    const debrisCount = 12 + Math.floor(Math.random() * 8);
    for (let i = 0; i < debrisCount; i++) {
      const size = 0.1 + Math.random() * 0.35;
      const geometry = new THREE.DodecahedronGeometry(size, 0);
      const color = DEBRIS_COLORS[Math.floor(Math.random() * DEBRIS_COLORS.length)];
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.9,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geometry, material);

      // Scatter around impact point
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 2.5;
      mesh.position.set(
        position.x + Math.cos(angle) * radius,
        position.y + Math.random() * 1.5,
        position.z + Math.sin(angle) * radius
      );
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.velocity = new THREE.Vector3(
        Math.cos(angle) * (1 + Math.random() * 3),
        1 + Math.random() * 3,
        Math.sin(angle) * (1 + Math.random() * 3)
      );
      mesh.userData.rotationSpeed = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6
      );

      this.impactGroup.add(mesh);
      debrisMeshes.push(mesh);
    }

    // Dust cloud puff
    const cloud = this.createDustCloud(position);
    this.impactGroup.add(cloud);
    dustClouds.push(cloud);
  }

  /**
   * Arrow impact: small wood splinters + dust.
   */
  private spawnArrowImpact(
    position: THREE.Vector3,
    debrisMeshes: THREE.Mesh[],
    dustClouds: THREE.Points[]
  ): void {
    // Wood splinters (thin elongated boxes)
    const splinterCount = 6 + Math.floor(Math.random() * 5);
    for (let i = 0; i < splinterCount; i++) {
      const length = 0.2 + Math.random() * 0.5;
      const thickness = 0.02 + Math.random() * 0.03;
      const geometry = new THREE.BoxGeometry(length, thickness, thickness * 2);
      const color = WOOD_SPLINTER_COLORS[Math.floor(Math.random() * WOOD_SPLINTER_COLORS.length)];
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.95,
        metalness: 0.0,
      });
      const mesh = new THREE.Mesh(geometry, material);

      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 1.2;
      mesh.position.set(
        position.x + Math.cos(angle) * radius,
        position.y + Math.random() * 0.8,
        position.z + Math.sin(angle) * radius
      );
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      mesh.castShadow = true;
      mesh.userData.velocity = new THREE.Vector3(
        Math.cos(angle) * (0.5 + Math.random() * 1.5),
        0.5 + Math.random() * 1.5,
        Math.sin(angle) * (0.5 + Math.random() * 1.5)
      );
      mesh.userData.rotationSpeed = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 4
      );

      this.impactGroup.add(mesh);
      debrisMeshes.push(mesh);
    }

    // Small dust cloud
    const cloud = this.createDustCloud(position, 0.6);
    this.impactGroup.add(cloud);
    dustClouds.push(cloud);
  }

  /**
   * Fire impact: fire particles + smoke + blackened ground area.
   */
  private spawnFireImpact(
    position: THREE.Vector3,
    debrisMeshes: THREE.Mesh[],
    dustClouds: THREE.Points[]
  ): void {
    // Fire particles (small glowing spheres)
    const fireCount = 20 + Math.floor(Math.random() * 15);
    for (let i = 0; i < fireCount; i++) {
      const size = 0.08 + Math.random() * 0.2;
      const geometry = new THREE.SphereGeometry(size, 4, 4);
      const color = FIRE_PARTICLE_COLORS[Math.floor(Math.random() * FIRE_PARTICLE_COLORS.length)];
      const material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.5,
        transparent: true,
        opacity: 0.9,
        roughness: 1.0,
        metalness: 0.0,
      });
      const mesh = new THREE.Mesh(geometry, material);

      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 1.5;
      mesh.position.set(
        position.x + Math.cos(angle) * radius,
        position.y + Math.random() * 2,
        position.z + Math.sin(angle) * radius
      );
      mesh.userData.velocity = new THREE.Vector3(
        Math.cos(angle) * (0.3 + Math.random() * 1),
        1 + Math.random() * 2,
        Math.sin(angle) * (0.3 + Math.random() * 1)
      );
      mesh.userData.isFire = true;
      mesh.userData.birthTime = performance.now() * 0.001;
      mesh.userData.maxLife = 0.8 + Math.random() * 1.2;

      this.impactGroup.add(mesh);
      debrisMeshes.push(mesh);
    }

    // Smoke cloud (larger, darker)
    const smokeCloud = this.createSmokeCloud(position);
    this.impactGroup.add(smokeCloud);
    dustClouds.push(smokeCloud);

    // Blackened ground area (flat disc)
    const groundGeometry = new THREE.CircleGeometry(2.0, 16);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: BLACKENED_GROUND_COLOR,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.7,
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(position.x, 0.02, position.z);
    ground.receiveShadow = true;
    this.impactGroup.add(ground);
    debrisMeshes.push(ground);

    // Small point light for fire glow
    const fireLight = new THREE.PointLight(0xFF6600, 2.0, 8);
    fireLight.position.set(position.x, 1, position.z);
    fireLight.userData.isFireLight = true;
    fireLight.userData.birthTime = performance.now() * 0.001;
    this.impactGroup.add(fireLight);
  }

  /**
   * Create a dust cloud particle system at the given position.
   */
  private createDustCloud(position: THREE.Vector3, scale: number = 1.0): THREE.Points {
    const particleCount = 60;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 4);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 2 * scale;
      positions[i * 3] = position.x + Math.cos(angle) * radius;
      positions[i * 3 + 1] = position.y + Math.random() * 1.5 * scale;
      positions[i * 3 + 2] = position.z + Math.sin(angle) * radius;

      // Dust color with alpha
      colors[i * 4] = 0.65;
      colors[i * 4 + 1] = 0.58;
      colors[i * 4 + 2] = 0.48;
      colors[i * 4 + 3] = 0.4 + Math.random() * 0.3;
      sizes[i] = (0.8 + Math.random() * 1.2) * scale;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.PointsMaterial({
      size: 1.2 * scale,
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    const cloud = new THREE.Points(geometry, material);
    cloud.userData.birthTime = performance.now() * 0.001;
    return cloud;
  }

  /**
   * Create a smoke cloud particle system (darker, larger particles).
   */
  private createSmokeCloud(position: THREE.Vector3): THREE.Points {
    const particleCount = 80;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 4);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 2.5;
      positions[i * 3] = position.x + Math.cos(angle) * radius;
      positions[i * 3 + 1] = position.y + Math.random() * 2;
      positions[i * 3 + 2] = position.z + Math.sin(angle) * radius;

      // Dark smoke color
      colors[i * 4] = 0.25;
      colors[i * 4 + 1] = 0.22;
      colors[i * 4 + 2] = 0.2;
      colors[i * 4 + 3] = 0.5 + Math.random() * 0.3;
      sizes[i] = 1.0 + Math.random() * 1.5;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.PointsMaterial({
      size: 1.8,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    const cloud = new THREE.Points(geometry, material);
    cloud.userData.birthTime = performance.now() * 0.001;
    return cloud;
  }

  /**
   * Update all active impact effects: animate debris physics, fade dust, etc.
   */
  private updateImpacts(delta: number): void {
    const gravity = -9.8;

    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const effect = this.impacts[i];
      effect.life -= delta;

      if (effect.life <= 0) {
        this.removeImpact(i);
        continue;
      }

      const lifeRatio = effect.life / effect.maxLife;

      // Animate debris meshes (gravity + rotation)
      for (const mesh of effect.debrisMeshes) {
        const vel = mesh.userData.velocity as THREE.Vector3 | undefined;
        const rotSpeed = mesh.userData.rotationSpeed as THREE.Vector3 | undefined;
        const isFire = mesh.userData.isFire === true;

        if (isFire) {
          // Fire particles: fade out and drift upward
          const birthTime = mesh.userData.birthTime ?? 0;
          const maxLife = mesh.userData.maxLife ?? 1.0;
          const age = (performance.now() * 0.001) - birthTime;
          const fireLifeRatio = Math.max(0, 1.0 - age / maxLife);

          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.opacity = fireLifeRatio * 0.9;
          mesh.position.y += delta * 1.5;
          mesh.scale.setScalar(fireLifeRatio);

          if (fireLifeRatio <= 0) {
            this.impactGroup.remove(mesh);
            mesh.geometry.dispose();
            mat.dispose();
          }
          continue;
        }

        // Ground disc (blackened area): fade opacity over time
        if (mesh.geometry.type === 'CircleGeometry') {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.opacity = lifeRatio * 0.7;
          continue;
        }

        // Regular debris: physics simulation
        if (vel) {
          vel.y += gravity * delta;
          mesh.position.x += vel.x * delta;
          mesh.position.y += vel.y * delta;
          mesh.position.z += vel.z * delta;

          // Ground collision
          if (mesh.position.y < 0.05) {
            mesh.position.y = 0.05;
            vel.y *= -0.2;
            vel.x *= 0.6;
            vel.z *= 0.6;
          }
        }

        if (rotSpeed) {
          mesh.rotation.x += rotSpeed.x * delta;
          mesh.rotation.y += rotSpeed.y * delta;
          mesh.rotation.z += rotSpeed.z * delta;
        }

        // Fade out near end of life
        if (lifeRatio < 0.3) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.transparent = true;
          mat.opacity = lifeRatio / 0.3;
        }
      }

      // Animate dust/smoke clouds (expand + fade)
      for (let j = effect.dustClouds.length - 1; j >= 0; j--) {
        const cloud = effect.dustClouds[j];
        const positions = cloud.geometry.attributes.position.array as Float32Array;
        const colors = cloud.geometry.attributes.color?.array as Float32Array | undefined;

        // Expand outward and drift up
        for (let k = 0; k < positions.length / 3; k++) {
          const cx = positions[k * 3] - effect.position.x;
          const cy = positions[k * 3 + 1] - effect.position.y;
          const cz = positions[k * 3 + 2] - effect.position.z;
          const dist = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1;

          positions[k * 3] += (cx / dist) * delta * 1.5;
          positions[k * 3 + 1] += delta * 1.0;
          positions[k * 3 + 2] += (cz / dist) * delta * 1.5;
        }

        // Fade alpha
        if (colors) {
          for (let k = 0; k < colors.length / 4; k++) {
            colors[k * 4 + 3] = Math.max(0, colors[k * 4 + 3] - delta * 0.4);
          }
        }

        cloud.geometry.attributes.position.needsUpdate = true;
        if (colors) cloud.geometry.attributes.color.needsUpdate = true;

        const mat = cloud.material as THREE.PointsMaterial;
        mat.opacity = lifeRatio * 0.6;
      }

      // Animate fire lights
      effect.debrisMeshes.forEach((child) => {
        if (child instanceof THREE.PointLight) {
          // Shouldn't happen, but handle gracefully
        }
      });
      // Also check children in impactGroup
      this.impactGroup.traverse((obj) => {
        if (obj instanceof THREE.PointLight && obj.userData.isFireLight) {
          const birthTime = obj.userData.birthTime ?? 0;
          const age = (performance.now() * 0.001) - birthTime;
          const fireRatio = Math.max(0, 1.0 - age / effect.maxLife);
          obj.intensity = fireRatio * 2.0 * (0.8 + Math.sin(performance.now() * 0.008) * 0.2);
        }
      });
    }
  }

  // ─── Query Methods ──────────────────────────────────────────────────────

  /**
   * Get all active (in-flight) projectiles.
   */
  public getActiveProjectiles(): Projectile[] {
    return Array.from(this.projectiles.values());
  }

  /**
   * Get all active impact effects.
   */
  public getActiveImpacts(): ImpactEffect[] {
    return [...this.impacts];
  }

  /**
   * Check if a specific projectile is still active.
   */
  public hasProjectile(id: string): boolean {
    return this.projectiles.has(id);
  }

  /**
   * Get the count of active projectiles.
   */
  public getProjectileCount(): number {
    return this.projectiles.size;
  }

  /**
   * Get the count of active impact effects.
   */
  public getImpactCount(): number {
    return this.impacts.length;
  }

  // ─── Internal Helpers ───────────────────────────────────────────────────

  private removeProjectile(id: string): void {
    const proj = this.projectiles.get(id);
    if (!proj) return;

    // Remove mesh from scene
    this.projectileGroup.remove(proj.mesh);
    proj.mesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
      if (obj instanceof THREE.PointLight) {
        // Lights don't need dispose
      }
    });

    // Remove and dispose all trails
    for (const trail of proj.trailMeshes) {
      this.trailGroup.remove(trail);
      trail.geometry.dispose();
      (trail.material as THREE.PointsMaterial).dispose();
    }

    this.projectiles.delete(id);
  }

  private removeImpact(index: number): void {
    const effect = this.impacts[index];

    // Remove and dispose debris meshes
    for (const mesh of effect.debrisMeshes) {
      this.impactGroup.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }

    // Remove and dispose dust clouds
    for (const cloud of effect.dustClouds) {
      this.impactGroup.remove(cloud);
      cloud.geometry.dispose();
      (cloud.material as THREE.PointsMaterial).dispose();
    }

    // Remove fire lights associated with this impact
    this.impactGroup.traverse((obj) => {
      if (obj instanceof THREE.PointLight && obj.userData.isFireLight) {
        this.impactGroup.remove(obj);
      }
    });

    this.impacts.splice(index, 1);
  }

  // ─── Cleanup ─────────────────────────────────────────────────────────────

  /**
   * Dispose all resources. Call when the system is no longer needed.
   */
  public dispose(): void {
    // Dispose all projectiles
    for (const proj of this.projectiles.values()) {
      this.projectileGroup.remove(proj.mesh);
      proj.mesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      for (const trail of proj.trailMeshes) {
        this.trailGroup.remove(trail);
        trail.geometry.dispose();
        (trail.material as THREE.PointsMaterial).dispose();
      }
    }
    this.projectiles.clear();

    // Dispose all impacts
    for (const effect of this.impacts) {
      for (const mesh of effect.debrisMeshes) {
        this.impactGroup.remove(mesh);
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
      for (const cloud of effect.dustClouds) {
        this.impactGroup.remove(cloud);
        cloud.geometry.dispose();
        (cloud.material as THREE.PointsMaterial).dispose();
      }
    }
    this.impacts = [];

    // Dispose remaining scene objects
    this.projectileGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.trailGroup.traverse((obj) => {
      if (obj instanceof THREE.Points) {
        obj.geometry.dispose();
        (obj.material as THREE.PointsMaterial).dispose();
      }
    });
    this.impactGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
      if (obj instanceof THREE.Points) {
        obj.geometry.dispose();
        (obj.material as THREE.PointsMaterial).dispose();
      }
    });
  }
}

// ─── Singleton Export ──────────────────────────────────────────────────────

let _instance: ProjectileEffectSystem | null = null;

/**
 * Get or create the singleton ProjectileEffectSystem instance.
 * Requires a parent THREE.Group to attach the effect groups to.
 */
export function getProjectileEffectSystem(parentGroup: THREE.Group): ProjectileEffectSystem {
  if (!_instance) {
    _instance = new ProjectileEffectSystem(parentGroup);
  }
  return _instance;
}

/**
 * Reset the singleton (useful for scene teardown/rebuild).
 */
export function resetProjectileEffectSystem(): void {
  if (_instance) {
    _instance.dispose();
    _instance = null;
  }
}

// Default singleton export — creates a standalone instance with its own root group.
// For integration with an existing scene, use getProjectileEffectSystem() instead.
const _rootGroup = new THREE.Group();
_rootGroup.name = 'projectile-effects-root';
export const projectileEffectSystem = new ProjectileEffectSystem(_rootGroup);

export default ProjectileEffectSystem;