// Siege Engine System
// Manages siege weapon mechanics: trebuchets, siege towers, and battering rams.
// Each engine has ammo, repair needs, and crew requirements.

import * as THREE from 'three';
import { SiegeEvent } from './CastleDestructionSystem';

// ─── Data Types ────────────────────────────────────────────────────────────

export type SiegeEngineType = 'trebuchet' | 'siege_tower' | 'battering_ram';

export interface SiegeEngineState {
  id: string;
  type: SiegeEngineType;
  name: string;
  position: THREE.Vector3;
  health: number;
  maxHealth: number;
  ammo: number;
  maxAmmo: number;
  crew: number;
  maxCrew: number;
  state: 'idle' | 'firing' | 'moving' | 'repairing' | 'destroyed' | 'deployed';
  targetPosition?: THREE.Vector3;
  currentTarget?: string; // segmentId or gateId
  fireCooldown: number;
  lastFireTime: number;
  mesh: THREE.Group;
  squadName: string;
}

export interface TrebuchetProjectile {
  id: string;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  gravity: number;
  lifetime: number;
  maxLifetime: number;
  damage: number;
  areaRadius: number;
  mesh: THREE.Mesh;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface SiegeEngineCallbacks {
  onDamageWall?: (segmentId: string, amount: number) => SiegeEvent[];
  onDamageGate?: (gateId: string, amount: number) => SiegeEvent[];
  onEvent?: (event: SiegeEvent) => void;
}

// ─── Siege Engine Configuration ────────────────────────────────────────────

const TREBUCHET_CONFIG = {
  maxHealth: 100,
  maxAmmo: 20,
  maxCrew: 8,
  fireCooldown: 5, // seconds
  baseDamage: 25,
  areaRadius: 8,
  projectileSpeed: 30,
  arcHeight: 40,
};

const SIEGE_TOWER_CONFIG = {
  maxHealth: 150,
  maxCrew: 30,
  moveSpeed: 2, // units per second
  climbDistance: 2, // units from wall to allow climbing
};

const BATTERING_RAM_CONFIG = {
  maxHealth: 120,
  maxCrew: 12,
  ramCooldown: 3, // seconds
  baseDamage: 15,
  moveSpeed: 3,
};

// ─── Siege Engine System ───────────────────────────────────────────────────

export class SiegeEngineSystem {
  private engines: Map<string, SiegeEngineState> = new Map();
  private projectiles: TrebuchetProjectile[] = [];
  private callbacks: SiegeEngineCallbacks = {};
  private engineGroup: THREE.Group;
  private projectileGroup: THREE.Group;

  // ID counter
  private engineIdCounter = 0;

  constructor(parentGroup: THREE.Group, callbacks: SiegeEngineCallbacks) {
    this.callbacks = callbacks;
    this.engineGroup = new THREE.Group();
    this.engineGroup.name = 'siege-engines';
    this.projectileGroup = new THREE.Group();
    this.projectileGroup.name = 'siege-projectiles';

    parentGroup.add(this.engineGroup);
    parentGroup.add(this.projectileGroup);
  }

  // ─── Engine Creation ────────────────────────────────────────────────────

  /**
   * Create a trebuchet siege engine.
   */
  public createTrebuchet(
    id: string,
    position: THREE.Vector3,
    squadName?: string
  ): SiegeEngineState {
    const state: SiegeEngineState = {
      id,
      type: 'trebuchet',
      name: `Trebuchet ${id}`,
      position: position.clone(),
      health: TREBUCHET_CONFIG.maxHealth,
      maxHealth: TREBUCHET_CONFIG.maxHealth,
      ammo: TREBUCHET_CONFIG.maxAmmo,
      maxAmmo: TREBUCHET_CONFIG.maxAmmo,
      crew: TREBUCHET_CONFIG.maxCrew,
      maxCrew: TREBUCHET_CONFIG.maxCrew,
      state: 'idle',
      fireCooldown: TREBUCHET_CONFIG.fireCooldown,
      lastFireTime: 0,
      mesh: this.buildTrebuchetMesh(position),
      squadName: squadName || `Trebuchet Squad ${id}`,
    };

    this.engines.set(id, state);
    this.engineGroup.add(state.mesh);
    return state;
  }

  /**
   * Create a siege tower.
   */
  public createSiegeTower(
    id: string,
    position: THREE.Vector3,
    squadName?: string
  ): SiegeEngineState {
    const state: SiegeEngineState = {
      id,
      type: 'siege_tower',
      name: `Siege Tower ${id}`,
      position: position.clone(),
      health: SIEGE_TOWER_CONFIG.maxHealth,
      maxHealth: SIEGE_TOWER_CONFIG.maxHealth,
      ammo: 0,
      maxAmmo: 0,
      crew: SIEGE_TOWER_CONFIG.maxCrew,
      maxCrew: SIEGE_TOWER_CONFIG.maxCrew,
      state: 'idle',
      fireCooldown: 0,
      lastFireTime: 0,
      mesh: this.buildSiegeTowerMesh(position),
      squadName: squadName || `Siege Tower ${id}`,
    };

    this.engines.set(id, state);
    this.engineGroup.add(state.mesh);
    return state;
  }

  /**
   * Create a battering ram.
   */
  public createBatteringRam(
    id: string,
    position: THREE.Vector3,
    squadName?: string
  ): SiegeEngineState {
    const state: SiegeEngineState = {
      id,
      type: 'battering_ram',
      name: `Battering Ram ${id}`,
      position: position.clone(),
      health: BATTERING_RAM_CONFIG.maxHealth,
      maxHealth: BATTERING_RAM_CONFIG.maxHealth,
      ammo: 0,
      maxAmmo: 0,
      crew: BATTERING_RAM_CONFIG.maxCrew,
      maxCrew: BATTERING_RAM_CONFIG.maxCrew,
      state: 'idle',
      fireCooldown: BATTERING_RAM_CONFIG.ramCooldown,
      lastFireTime: 0,
      mesh: this.buildBatteringRamMesh(position),
      squadName: squadName || `Ram Squad ${id}`,
    };

    this.engines.set(id, state);
    this.engineGroup.add(state.mesh);
    return state;
  }

  // ─── Trebuchet Actions ──────────────────────────────────────────────────

  /**
   * Fire a trebuchet projectile toward the target coordinates.
   * Deals area damage to wall segments near the impact point.
   */
  public fireTrebuchet(engineId: string, targetX: number, targetY: number, targetZ?: number): SiegeEvent[] {
    const engine = this.engines.get(engineId);
    if (!engine || engine.type !== 'trebuchet') return [];
    if (engine.state === 'destroyed') return [];
    if (engine.ammo <= 0) {
      return [{
        id: `evt-ammo-${Date.now()}`,
        timestamp: Date.now(),
        type: 'siege_engine_deployed',
        message: `${engine.squadName} out of ammo!`,
        severity: 'warning',
      }];
    }

    const now = Date.now() / 1000;
    if (now - engine.lastFireTime < engine.fireCooldown) {
      return [{
        id: `evt-cooldown-${Date.now()}`,
        timestamp: Date.now(),
        type: 'siege_engine_deployed',
        message: `${engine.squadName} reloading...`,
        severity: 'info',
      }];
    }

    engine.state = 'firing';
    engine.ammo--;
    engine.lastFireTime = now;

    const zCoord = targetZ ?? targetY; // Allow 2D target for backward compat
    const projectile = this.launchProjectile(engine, targetX, targetY, zCoord);
    this.projectiles.push(projectile);

    const events: SiegeEvent[] = [{
      id: `evt-fire-${Date.now()}`,
      timestamp: Date.now(),
      type: 'trebuchet_hit',
      message: `${engine.squadName} fires at the wall!`,
      severity: 'warning',
      data: { engineId, targetX, targetY, targetZ: zCoord },
    }];

    if (this.callbacks.onEvent) {
      events.forEach((e) => this.callbacks.onEvent!(e));
    }

    return events;
  }

  private launchProjectile(
    engine: SiegeEngineState,
    targetX: number,
    targetY: number,
    targetZ: number
  ): TrebuchetProjectile {
    const startPos = engine.position.clone();
    startPos.y += 4; // Launch from arm height

    const endPos = new THREE.Vector3(targetX, targetY, targetZ);
    const direction = new THREE.Vector3().subVectors(endPos, startPos);
    const distance = direction.length();

    // Calculate launch velocity for parabolic arc
    const speed = TREBUCHET_CONFIG.projectileSpeed;
    const arcHeight = TREBUCHET_CONFIG.arcHeight;

    // Time to reach target
    const timeToTarget = distance / speed;

    // Horizontal velocity
    const hVelocity = direction.clone().normalize().multiplyScalar(speed);

    // Vertical velocity (need to reach arc height and come back down)
    // v_y = sqrt(2 * g * h) for peak, then symmetric
    const gravity = 9.8;
    const vY = Math.sqrt(2 * gravity * arcHeight);

    const velocity = new THREE.Vector3(hVelocity.x, vY, hVelocity.z);

    // Create projectile mesh
    const geometry = new THREE.SphereGeometry(0.5, 8, 8);
    const material = new THREE.MeshStandardMaterial({
      color: 0xff6600,
      emissive: 0xff4400,
      emissiveIntensity: 1.0,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(startPos);
    this.projectileGroup.add(mesh);

    return {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      position: startPos.clone(),
      velocity,
      gravity,
      lifetime: timeToTarget + 1,
      maxLifetime: timeToTarget + 1,
      damage: TREBUCHET_CONFIG.baseDamage,
      areaRadius: TREBUCHET_CONFIG.areaRadius,
      mesh,
      targetX,
      targetY,
      targetZ,
    };
  }

  // ─── Siege Tower Actions ────────────────────────────────────────────────

  /**
   * Move a siege tower toward a wall position.
   * When adjacent, allows infantry to climb.
   */
  public moveSiegeTower(engineId: string, wallPosition: THREE.Vector3): SiegeEvent[] {
    const engine = this.engines.get(engineId);
    if (!engine || engine.type !== 'siege_tower') return [];
    if (engine.state === 'destroyed') return [];

    engine.state = 'moving';
    engine.targetPosition = wallPosition.clone();
    engine.currentTarget = undefined;

    const events: SiegeEvent[] = [{
      id: `evt-move-${Date.now()}`,
      timestamp: Date.now(),
      type: 'siege_engine_deployed',
      message: `${engine.squadName} advancing toward the wall`,
      severity: 'info',
      data: { engineId, targetX: wallPosition.x, targetZ: wallPosition.z },
    }];

    if (this.callbacks.onEvent) {
      events.forEach((e) => this.callbacks.onEvent!(e));
    }

    return events;
  }

  /**
   * Check if a siege tower is adjacent to a wall (can allow climbing).
   */
  public isSiegeTowerAdjacent(engineId: string, wallPosition: THREE.Vector3): boolean {
    const engine = this.engines.get(engineId);
    if (!engine || engine.type !== 'siege_tower') return false;

    const dx = engine.position.x - wallPosition.x;
    const dz = engine.position.z - wallPosition.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    return dist <= SIEGE_TOWER_CONFIG.climbDistance;
  }

  // ─── Battering Ram Actions ──────────────────────────────────────────────

  /**
   * Ram a gate with the battering ram.
   * Deals focused damage to the specified gate.
   */
  public ramGate(engineId: string, gateId: string): SiegeEvent[] {
    const engine = this.engines.get(engineId);
    if (!engine || engine.type !== 'battering_ram') return [];
    if (engine.state === 'destroyed') return [];

    const now = Date.now() / 1000;
    if (now - engine.lastFireTime < engine.fireCooldown) {
      return [{
        id: `evt-ram-cooldown-${Date.now()}`,
        timestamp: Date.now(),
        type: 'siege_engine_deployed',
        message: `${engine.squadName} recovering from last strike`,
        severity: 'info',
      }];
    }

    engine.state = 'firing';
    engine.lastFireTime = now;
    engine.currentTarget = gateId;

    // Apply damage to gate via callback
    const damage = BATTERING_RAM_CONFIG.baseDamage + Math.floor(Math.random() * 10);
    const events: SiegeEvent[] = [];

    if (this.callbacks.onDamageGate) {
      const gateEvents = this.callbacks.onDamageGate(gateId, damage);
      events.push(...gateEvents);
    }

    events.unshift({
      id: `evt-ram-${Date.now()}`,
      timestamp: Date.now(),
      type: 'gate_damage',
      message: `${engine.squadName} strikes the gate! (${damage} damage)`,
      severity: 'warning',
      data: { engineId, gateId, damage },
    });

    if (this.callbacks.onEvent) {
      events.forEach((e) => this.callbacks.onEvent!(e));
    }

    return events;
  }

  // ─── General Engine Management ──────────────────────────────────────────

  /**
   * Get all siege engines.
   */
  public getAllEngines(): SiegeEngineState[] {
    return Array.from(this.engines.values());
  }

  /**
   * Get a specific siege engine.
   */
  public getEngine(id: string): SiegeEngineState | undefined {
    return this.engines.get(id);
  }

  /**
   * Get engines by type.
   */
  public getEnginesByType(type: SiegeEngineType): SiegeEngineState[] {
    return Array.from(this.engines.values()).filter((e) => e.type === type);
  }

  /**
   * Repair a siege engine.
   */
  public repairEngine(engineId: string, amount: number): SiegeEvent[] {
    const engine = this.engines.get(engineId);
    if (!engine) return [];

    engine.health = Math.min(engine.maxHealth, engine.health + amount);

    if (engine.health <= 0) {
      engine.state = 'idle';
    }

    return [{
      id: `evt-repair-${Date.now()}`,
      timestamp: Date.now(),
      type: 'siege_engine_repair',
      message: `Engineer Squad is repairing ${engine.squadName}`,
      severity: 'info',
      data: { engineId, health: engine.health },
    }];
  }

  /**
   * Reload a trebuchet's ammo.
   */
  public reloadEngine(engineId: string, amount: number): void {
    const engine = this.engines.get(engineId);
    if (!engine || engine.type !== 'trebuchet') return;

    engine.ammo = Math.min(engine.maxAmmo, engine.ammo + amount);
  }

  /**
   * Add crew to a siege engine.
   */
  public addCrew(engineId: string, count: number): void {
    const engine = this.engines.get(engineId);
    if (!engine) return;

    engine.crew = Math.min(engine.maxCrew, engine.crew + count);
  }

  /**
   * Remove crew from a siege engine.
   */
  public removeCrew(engineId: string, count: number): void {
    const engine = this.engines.get(engineId);
    if (!engine) return;

    engine.crew = Math.max(0, engine.crew - count);
    if (engine.crew <= 0) {
      engine.state = 'idle';
    }
  }

  /**
   * Destroy a siege engine.
   */
  public destroyEngine(engineId: string): void {
    const engine = this.engines.get(engineId);
    if (!engine) return;

    engine.state = 'destroyed';
    engine.health = 0;

    // Fade out mesh
    engine.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const mat = child.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.3;
        mat.transparent = true;
      }
    });
  }

  // ─── Animation Update ───────────────────────────────────────────────────

  /**
   * Update all siege engines and projectiles. Call this each frame.
   */
  public update(delta: number): void {
    // Update projectiles
    this.updateProjectiles(delta);

    // Update engine positions (siege towers moving)
    for (const engine of this.engines.values()) {
      if (engine.state === 'moving' && engine.targetPosition) {
        this.moveEngineTowardTarget(engine, delta);
      }

      // Reset firing state after cooldown
      if (engine.state === 'firing') {
        const now = Date.now() / 1000;
        if (now - engine.lastFireTime >= engine.fireCooldown) {
          engine.state = 'idle';
        }
      }

      // Check if siege tower reached wall
      if (engine.type === 'siege_tower' && engine.state === 'moving' && engine.targetPosition) {
        if (this.isSiegeTowerAdjacent(engine.id, engine.targetPosition)) {
          engine.state = 'deployed';
        }
      }
    }
  }

  private updateProjectiles(delta: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.lifetime -= delta;

      // Update physics
      proj.velocity.y -= proj.gravity * delta;
      proj.position.x += proj.velocity.x * delta;
      proj.position.y += proj.velocity.y * delta;
      proj.position.z += proj.velocity.z * delta;

      // Update mesh
      proj.mesh.position.copy(proj.position);

      // Check if projectile reached target area
      const dx = proj.position.x - proj.targetX;
      const dy = proj.position.y - proj.targetY;
      const dz = proj.position.z - proj.targetZ;
      const distToTarget = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Check if projectile hit ground or target
      if (proj.position.y <= 0 || proj.lifetime <= 0 || distToTarget < 5) {
        // Impact - deal area damage
        this.handleProjectileImpact(proj);

        // Remove projectile
        this.projectileGroup.remove(proj.mesh);
        proj.mesh.geometry.dispose();
        (proj.mesh.material as THREE.MeshStandardMaterial).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private handleProjectileImpact(projectile: TrebuchetProjectile): void {
    // Find wall segments in the area of effect
    // We'll dispatch the damage through the callback system
    if (this.callbacks.onEvent) {
      this.callbacks.onEvent({
        id: `evt-impact-${Date.now()}`,
        timestamp: Date.now(),
        type: 'trebuchet_hit',
        message: `Trebuchet projectile impacts the wall!`,
        severity: 'warning',
        data: {
          impactX: projectile.targetX,
          impactY: projectile.targetY,
          damage: projectile.damage,
          areaRadius: projectile.areaRadius,
        },
      });
    }
  }

  private moveEngineTowardTarget(engine: SiegeEngineState, delta: number): void {
    if (!engine.targetPosition) return;

    const speed = engine.type === 'siege_tower'
      ? SIEGE_TOWER_CONFIG.moveSpeed
      : BATTERING_RAM_CONFIG.moveSpeed;

    const direction = new THREE.Vector3().subVectors(engine.targetPosition, engine.position);
    direction.y = 0; // Keep on ground
    const distance = direction.length();

    if (distance > 0.5) {
      direction.normalize();
      const moveAmount = Math.min(speed * delta, distance);
      engine.position.add(direction.multiplyScalar(moveAmount));
      engine.mesh.position.copy(engine.position);
    }
  }

  // ─── Mesh Builders ──────────────────────────────────────────────────────

  private buildTrebuchetMesh(position: THREE.Vector3): THREE.Group {
    const group = new THREE.Group();

    // Base platform
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(3, 0.5, 3),
      new THREE.MeshStandardMaterial({ color: 0x654321, roughness: 0.8 })
    );
    base.position.y = 0.25;
    base.castShadow = true;
    group.add(base);

    // Support pillars
    const pillarGeo = new THREE.CylinderGeometry(0.2, 0.25, 5, 6);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x8b6914, roughness: 0.7 });
    const pillarPositions = [
      { x: -1.2, z: -1.2 },
      { x: 1.2, z: -1.2 },
      { x: -1.2, z: 1.2 },
      { x: 1.2, z: 1.2 },
    ];
    pillarPositions.forEach((pos) => {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(pos.x, 2.75, pos.z);
      pillar.castShadow = true;
      group.add(pillar);
    });

    // Cross beams
    const beamGeo = new THREE.BoxGeometry(3, 0.3, 0.3);
    const beam1 = new THREE.Mesh(beamGeo, pillarMat);
    beam1.position.set(0, 5, -1.2);
    group.add(beam1);
    const beam2 = beam1.clone();
    beam2.position.z = 1.2;
    group.add(beam2);

    // Throwing arm
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 5, 0);

    const armGeo = new THREE.BoxGeometry(6, 0.3, 0.4);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x654321, roughness: 0.8 });
    const arm = new THREE.Mesh(armGeo, armMat);
    arm.position.x = 1.5;
    arm.castShadow = true;
    armPivot.add(arm);

    // Counterweight
    const counterweight = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.2, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.3, roughness: 0.6 })
    );
    counterweight.position.set(-2.5, -0.5, 0);
    counterweight.castShadow = true;
    armPivot.add(counterweight);

    // Sling/bucket at end
    const sling = new THREE.Mesh(
      new THREE.ConeGeometry(0.6, 0.8, 6, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x8b7355, side: THREE.DoubleSide })
    );
    sling.position.set(4.2, -0.3, 0);
    armPivot.add(sling);

    armPivot.rotation.z = -0.3; // Resting angle
    group.add(armPivot);

    group.position.copy(position);
    return group;
  }

  private buildSiegeTowerMesh(position: THREE.Vector3): THREE.Group {
    const group = new THREE.Group();

    // Main tower body
    const bodyGeo = new THREE.BoxGeometry(4, 10, 4);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x8b7355,
      roughness: 0.8,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Tower roof (angled)
    const roofGeo = new THREE.ConeGeometry(3.5, 3, 4);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x654321, roughness: 0.9 });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 11.5;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);

    // Front ramp (bridge)
    const rampGeo = new THREE.BoxGeometry(3.5, 0.3, 3);
    const ramp = new THREE.Mesh(rampGeo, bodyMat);
    ramp.position.set(0, 3, 2.5);
    ramp.rotation.x = -0.3;
    ramp.castShadow = true;
    group.add(ramp);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.3, 12);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.9 });
    const wheelPositions = [
      { x: -1.8, z: -1.8 },
      { x: 1.8, z: -1.8 },
      { x: -1.8, z: 1.8 },
      { x: 1.8, z: 1.8 },
    ];
    wheelPositions.forEach((pos) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(pos.x, 0.8, pos.z);
      wheel.rotation.z = Math.PI / 2;
      wheel.castShadow = true;
      group.add(wheel);
    });

    // Windows/openings
    const windowGeo = new THREE.BoxGeometry(0.8, 1.2, 0.2);
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
    for (let floor = 0; floor < 3; floor++) {
      for (let side = 0; side < 4; side++) {
        const window = new THREE.Mesh(windowGeo, windowMat);
        const y = 3 + floor * 3;
        if (side === 0) {
          window.position.set(0, y, 2.01);
        } else if (side === 1) {
          window.position.set(0, y, -2.01);
          window.rotation.y = Math.PI;
        } else if (side === 2) {
          window.position.set(2.01, y, 0);
          window.rotation.y = Math.PI / 2;
        } else {
          window.position.set(-2.01, y, 0);
          window.rotation.y = -Math.PI / 2;
        }
        group.add(window);
      }
    }

    group.position.copy(position);
    return group;
  }

  private buildBatteringRamMesh(position: THREE.Vector3): THREE.Group {
    const group = new THREE.Group();

    // Main beam
    const beamGeo = new THREE.BoxGeometry(0.5, 0.5, 6);
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x654321, roughness: 0.8 });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 1.5;
    beam.castShadow = true;
    group.add(beam);

    // Ram head (iron tip)
    const ramHeadGeo = new THREE.ConeGeometry(0.4, 1, 8);
    const ramHeadMat = new THREE.MeshStandardMaterial({
      color: 0x444444,
      metalness: 0.7,
      roughness: 0.3,
    });
    const ramHead = new THREE.Mesh(ramHeadGeo, ramHeadMat);
    ramHead.rotation.x = Math.PI / 2;
    ramHead.position.set(0, 1.5, 3.5);
    ramHead.castShadow = true;
    group.add(ramHead);

    // Protective cover (roof)
    const coverGeo = new THREE.BoxGeometry(3, 0.2, 4);
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.9 });
    const cover = new THREE.Mesh(coverGeo, coverMat);
    cover.position.y = 3.5;
    cover.castShadow = true;
    group.add(cover);

    // Cover supports
    const supportGeo = new THREE.CylinderGeometry(0.1, 0.1, 2, 4);
    const supportMat = new THREE.MeshStandardMaterial({ color: 0x654321 });
    const supportPositions = [
      { x: -1.3, z: -1.5 },
      { x: 1.3, z: -1.5 },
      { x: -1.3, z: 1.5 },
      { x: 1.3, z: 1.5 },
    ];
    supportPositions.forEach((pos) => {
      const support = new THREE.Mesh(supportGeo, supportMat);
      support.position.set(pos.x, 2.5, pos.z);
      group.add(support);
    });

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.2, 8);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.9 });
    const wheelPositions = [
      { x: -1, z: -1 },
      { x: 1, z: -1 },
      { x: -1, z: 1 },
      { x: 1, z: 1 },
    ];
    wheelPositions.forEach((pos) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(pos.x, 0.6, pos.z);
      wheel.rotation.z = Math.PI / 2;
      wheel.castShadow = true;
      group.add(wheel);
    });

    group.position.copy(position);
    return group;
  }

  // ─── Cleanup ─────────────────────────────────────────────────────────────

  public dispose(): void {
    this.engineGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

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

    this.projectiles = [];
    this.engines.clear();
  }
}

export default SiegeEngineSystem;