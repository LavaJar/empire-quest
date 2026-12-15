// Fire Damage System
// Manages fire zones on the battlefield: ignition sources, fire spread
// to adjacent structures, smoke and fire particle effects, and damage
// to wall segments, bridges, and buildings over time.

import * as THREE from 'three';

// ─── Data Types ────────────────────────────────────────────────────────────

export interface FireZone {
  id: string;
  position: THREE.Vector3;
  radius: number;
  intensity: number; // 0-1
  duration: number; // seconds remaining
  source: 'arrow' | 'trebuchet' | 'oil' | 'spreading';
  affectedStructures: string[]; // ids of structures currently burning
  smokeParticles: SmokeParticle[];
  fireParticles: FireParticle[];
  createdAt: number;
}

export interface SmokeParticle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  mesh: THREE.Mesh | null;
}

export interface FireParticle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  pointSprite: THREE.Points | null;
}

export interface FireDamageEvent {
  id: string;
  timestamp: number;
  type:
    | 'fire_ignited'
    | 'fire_spread'
    | 'structure_damaged'
    | 'structure_destroyed'
    | 'fire_extinguished'
    | 'fire_expired';
  message: string;
  severity: 'info' | 'warning' | 'critical';
  fireId?: string;
  structureId?: string;
  damage?: number;
  data?: Record<string, unknown>;
}

export type FireEventListener = (event: FireDamageEvent) => void;

// ─── Fire Configuration ────────────────────────────────────────────────────

const FIRE_CONFIG = {
  // Source-specific settings
  arrow: {
    radius: 3,
    intensity: 0.3,
    duration: 15,
    damagePerSecond: 2,
    spreadChance: 0.02,
  },
  trebuchet: {
    radius: 6,
    intensity: 0.7,
    duration: 30,
    damagePerSecond: 5,
    spreadChance: 0.08,
  },
  oil: {
    radius: 8,
    intensity: 1.0,
    duration: 45,
    damagePerSecond: 8,
    spreadChance: 0.12,
  },
  spreading: {
    radius: 4,
    intensity: 0.5,
    duration: 25,
    damagePerSecond: 3,
    spreadChance: 0.05,
  },
  // Spread mechanics
  spreadRadius: 10, // max distance fire can spread to adjacent structures
  minSpreadInterval: 3, // minimum seconds between spread attempts
  // Particle counts
  smokeSpawnRate: 2, // smoke particles per second
  fireSpawnRate: 5, // fire particles per second
};

// ─── Fire Damage System ───────────────────────────────────────────────────

export class FireDamageSystem {
  private fireZones: Map<string, FireZone> = new Map();
  private events: FireDamageEvent[] = [];
  private eventListeners: FireEventListener[] = [];

  // Three.js groups
  private fireGroup: THREE.Group;
  private smokeGroup: THREE.Group;

  // Callbacks for external damage application
  private onStructureDamage?: (structureId: string, damage: number) => void;
  private onStructureDestroyed?: (structureId: string) => void;
  private structureHealth: Map<string, number> = new Map();

  // ID counter
  private fireIdCounter = 0;
  private eventIdCounter = 0;

  constructor(parentGroup: THREE.Group) {
    this.fireGroup = new THREE.Group();
    this.fireGroup.name = 'fire-particles';
    this.smokeGroup = new THREE.Group();
    this.smokeGroup.name = 'smoke-particles';
    parentGroup.add(this.fireGroup);
    parentGroup.add(this.smokeGroup);
  }

  // ─── Structure Registration ─────────────────────────────────────────────

  /**
   * Register a structure for fire damage tracking.
   * Call this for wall segments, bridges, and buildings.
   */
  public registerStructure(id: string, health: number): void {
    this.structureHealth.set(id, health);
  }

  /**
   * Update a registered structure's health.
   */
  public updateStructureHealth(id: string, health: number): void {
    this.structureHealth.set(id, health);
  }

  /**
   * Set callbacks for applying damage to structures.
   */
  public setDamageCallbacks(
    onDamage: (structureId: string, damage: number) => void,
    onDestroyed?: (structureId: string) => void
  ): void {
    this.onStructureDamage = onDamage;
    this.onStructureDestroyed = onDestroyed;
  }

  // ─── Ignition ────────────────────────────────────────────────────────────

  /**
   * Ignite a fire at the given position with the specified source type.
   * Optionally target specific structures to immediately affect.
   * Returns the fire zone id.
   */
  public ignite(
    position: THREE.Vector3,
    source: FireZone['source'],
    targetStructureIds?: string[]
  ): string {
    const config = FIRE_CONFIG[source];
    const id = `fire-${this.fireIdCounter++}`;

    const fireZone: FireZone = {
      id,
      position: position.clone(),
      radius: config.radius,
      intensity: config.intensity,
      duration: config.duration,
      source,
      affectedStructures: targetStructureIds ? [...targetStructureIds] : [],
      smokeParticles: [],
      fireParticles: [],
      createdAt: Date.now(),
    };

    // Auto-detect nearby registered structures
    this.detectNearbyStructures(fireZone);

    // Spawn initial particles
    this.spawnFireParticles(fireZone, 8);
    this.spawnSmokeParticles(fireZone, 4);

    this.fireZones.set(id, fireZone);

    this.emitEvent('fire_ignited', `Fire ignited at ${position.x.toFixed(1)}, ${position.z.toFixed(1)} (${source})`, 'warning', {
      fireId: id,
      source,
      position,
      affectedCount: fireZone.affectedStructures.length,
    });

    return id;
  }

  /**
   * Detect and add nearby registered structures to a fire zone.
   */
  private detectNearbyStructures(fireZone: FireZone): void {
    for (const [structureId, _] of this.structureHealth.entries()) {
      // Skip if already affected
      if (fireZone.affectedStructures.includes(structureId)) continue;

      // We don't have positions for structures here, so rely on explicit targeting
      // or the caller passing targetStructureIds.
    }
  }

  /**
   * Add a structure to an existing fire zone's affected list.
   */
  public addAffectedStructure(fireId: string, structureId: string): boolean {
    const fireZone = this.fireZones.get(fireId);
    if (!fireZone) return false;

    if (!fireZone.affectedStructures.includes(structureId)) {
      fireZone.affectedStructures.push(structureId);
      return true;
    }
    return false;
  }

  // ─── Fire Spread ─────────────────────────────────────────────────────────

  /**
   * Attempt to spread fire from active zones to nearby structures.
   * Call this periodically (e.g., every few seconds).
   */
  public spreadFire(): FireDamageEvent[] {
    const events: FireDamageEvent[] = [];
    const activeZones = this.getActiveFires();

    for (const fireZone of activeZones) {
      const config = FIRE_CONFIG[fireZone.source];

      // Chance to spread based on intensity and source config
      if (Math.random() > config.spreadChance * fireZone.intensity) continue;

      // Find unburned structures within spread radius
      for (const [structureId, _] of this.structureHealth.entries()) {
        // Skip already-affected structures
        if (fireZone.affectedStructures.includes(structureId)) continue;

        // Check if any existing fire already affects this structure
        const alreadyBurning = Array.from(this.fireZones.values()).some(
          (z) => z.affectedStructures.includes(structureId)
        );
        if (alreadyBurning) continue;

        // For spread, we create a new fire zone near the original
        const spreadOffset = new THREE.Vector3(
          (Math.random() - 0.5) * FIRE_CONFIG.spreadRadius,
          0,
          (Math.random() - 0.5) * FIRE_CONFIG.spreadRadius
        );
        const spreadPosition = fireZone.position.clone().add(spreadOffset);

        const newFireId = this.ignite(spreadPosition, 'spreading', [structureId]);

        events.push({
          id: `spread-evt-${++this.eventIdCounter}`,
          timestamp: Date.now(),
          type: 'fire_spread',
          message: `Fire spread to ${structureId}!`,
          severity: 'critical',
          fireId: newFireId,
          structureId,
          data: {
            sourceFireId: fireZone.id,
            newFireId,
            spreadPosition,
          },
        });

        // Limit spread to one new fire per active zone per call
        break;
      }
    }

    return events;
  }

  // ─── Update Loop ─────────────────────────────────────────────────────────

  /**
   * Update all fire zones each frame.
   * Handles duration countdown, damage application, particle spawning,
   * and visual updates.
   */
  public update(delta: number): void {
    const activeZones = this.getActiveFires();

    for (const fireZone of activeZones) {
      // Decrease duration
      fireZone.duration -= delta;

      // Natural intensity decay over time
      const ageRatio = 1 - fireZone.duration / FIRE_CONFIG[fireZone.source].duration;
      fireZone.intensity = Math.max(0.1, fireZone.intensity * (1 - ageRatio * 0.1));

      // Apply damage to affected structures
      this.applyFireDamage(fireZone, delta);

      // Spawn new particles
      const smokeCount = Math.floor(FIRE_CONFIG.smokeSpawnRate * fireZone.intensity * delta);
      const fireCount = Math.floor(FIRE_CONFIG.fireSpawnRate * fireZone.intensity * delta);

      if (smokeCount > 0) {
        this.spawnSmokeParticles(fireZone, smokeCount);
      }
      if (fireCount > 0) {
        this.spawnFireParticles(fireZone, fireCount);
      }

      // Update existing particles
      this.updateSmokeParticles(fireZone, delta);
      this.updateFireParticles(fireZone, delta);

      // Fire expired
      if (fireZone.duration <= 0) {
        this.extinguish(fireZone.id);
        this.emitEvent('fire_expired', `Fire ${fireZone.id} burned out`, 'info', {
          fireId: fireZone.id,
          source: fireZone.source,
        });
      }
    }

    // Clean up zones with no structures and no duration
    for (const [id, zone] of this.fireZones.entries()) {
      if (zone.duration <= 0) {
        this.cleanupFireZone(zone);
        this.fireZones.delete(id);
      }
    }
  }

  /**
   * Apply fire damage to all affected structures in a zone.
   */
  private applyFireDamage(fireZone: FireZone, delta: number): void {
    const config = FIRE_CONFIG[fireZone.source];
    const damage = config.damagePerSecond * fireZone.intensity * delta;

    for (const structureId of fireZone.affectedStructures) {
      const currentHealth = this.structureHealth.get(structureId);
      if (currentHealth === undefined) continue;

      const newHealth = Math.max(0, currentHealth - damage);
      this.structureHealth.set(structureId, newHealth);

      // Notify external damage handler
      if (this.onStructureDamage) {
        this.onStructureDamage(structureId, damage);
      }

      // Check for destruction
      if (currentHealth > 0 && newHealth <= 0) {
        if (this.onStructureDestroyed) {
          this.onStructureDestroyed(structureId);
        }

        this.emitEvent('structure_destroyed', `Structure ${structureId} destroyed by fire!`, 'critical', {
          fireId: fireZone.id,
          structureId,
        });

        // Remove from affected list
        fireZone.affectedStructures = fireZone.affectedStructures.filter(
          (id) => id !== structureId
        );
      } else if (damage > 0.1) {
        this.emitEvent('structure_damaged', `Structure ${structureId} burning (${newHealth.toFixed(1)}% health)`, 'warning', {
          fireId: fireZone.id,
          structureId,
          damage: Math.round(damage * 100) / 100,
          health: newHealth,
        });
      }
    }
  }

  // ─── Extinguish ──────────────────────────────────────────────────────────

  /**
   * Extinguish a fire zone.
   * Spawns a burst of smoke as the fire dies out.
   */
  public extinguish(fireId: string): boolean {
    const fireZone = this.fireZones.get(fireId);
    if (!fireZone) return false;

    // Spawn extra smoke as the fire dies
    this.spawnSmokeParticles(fireZone, 6);

    fireZone.duration = 0;
    fireZone.intensity = 0;

    this.emitEvent('fire_extinguished', `Fire ${fireId} extinguished`, 'info', {
      fireId,
    });

    return true;
  }

  // ─── Query Methods ──────────────────────────────────────────────────────

  /**
   * Get all active (non-expired) fire zones.
   */
  public getActiveFires(): FireZone[] {
    return Array.from(this.fireZones.values()).filter(
      (z) => z.duration > 0
    );
  }

  /**
   * Get a specific fire zone.
   */
  public getFireZone(id: string): FireZone | undefined {
    return this.fireZones.get(id);
  }

  /**
   * Get all fire zones (including expired ones pending cleanup).
   */
  public getAllFireZones(): FireZone[] {
    return Array.from(this.fireZones.values());
  }

  /**
   * Get the count of active fires.
   */
  public getActiveFireCount(): number {
    return this.getActiveFires().length;
  }

  /**
   * Get fires affecting a specific structure.
   */
  public getFiresAffectingStructure(structureId: string): FireZone[] {
    return Array.from(this.fireZones.values()).filter(
      (z) => z.duration > 0 && z.affectedStructures.includes(structureId)
    );
  }

  /**
   * Get recent fire events.
   */
  public getEvents(): FireDamageEvent[] {
    return [...this.events];
  }

  /**
   * Subscribe to fire events.
   */
  public onEvent(listener: FireEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      this.eventListeners = this.eventListeners.filter((l) => l !== listener);
    };
  }

  // ─── Smoke Particles ─────────────────────────────────────────────────────

  /**
   * Spawn gray smoke spheres that rise and fade above a fire zone.
   */
  private spawnSmokeParticles(fireZone: FireZone, count: number): void {
    for (let i = 0; i < count; i++) {
      const maxLife = 2 + Math.random() * 4;
      const size = 0.3 + Math.random() * 0.6 * fireZone.intensity;

      // Random position within fire radius
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * fireZone.radius * 0.6;

      const particle: SmokeParticle = {
        position: new THREE.Vector3(
          fireZone.position.x + Math.cos(angle) * dist,
          fireZone.position.y + Math.random() * 2,
          fireZone.position.z + Math.sin(angle) * dist
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.15,
          0.3 + Math.random() * 0.5,
          (Math.random() - 0.5) * 0.15
        ),
        life: maxLife,
        maxLife,
        size,
        mesh: null,
      };

      // Create smoke mesh — gray sphere
      const geometry = new THREE.SphereGeometry(size, 6, 6);
      const material = new THREE.MeshStandardMaterial({
        color: 0x666666,
        transparent: true,
        opacity: 0.5 * fireZone.intensity,
        roughness: 1.0,
        metalness: 0.0,
      });

      particle.mesh = new THREE.Mesh(geometry, material);
      particle.mesh.position.copy(particle.position);
      particle.mesh.castShadow = false;
      this.smokeGroup.add(particle.mesh);

      fireZone.smokeParticles.push(particle);
    }
  }

  /**
   * Update smoke particles: rise, expand, and fade.
   */
  private updateSmokeParticles(fireZone: FireZone, delta: number): void {
    fireZone.smokeParticles = fireZone.smokeParticles.filter((p) => {
      p.life -= delta;
      if (p.life <= 0) {
        this.removeParticleMesh(p.mesh);
        return false;
      }

      // Move upward with slight drift
      p.position.x += p.velocity.x * delta;
      p.position.y += p.velocity.y * delta;
      p.position.z += p.velocity.z * delta;

      // Update mesh
      if (p.mesh) {
        p.mesh.position.copy(p.position);

        // Fade out and expand
        const lifeRatio = p.life / p.maxLife;
        const mat = p.mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = lifeRatio * 0.5 * fireZone.intensity;
        p.mesh.scale.setScalar(1 + (1 - lifeRatio) * 1.5);
      }

      return true;
    });
  }

  // ─── Fire Particles ──────────────────────────────────────────────────────

  /**
   * Spawn orange/red point sprites that flicker within a fire zone.
   */
  private spawnFireParticles(fireZone: FireZone, count: number): void {
    for (let i = 0; i < count; i++) {
      const maxLife = 0.5 + Math.random() * 1.5;
      const size = 0.2 + Math.random() * 0.5 * fireZone.intensity;

      // Random position within fire radius
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * fireZone.radius * 0.5;

      // Fire color: orange to red
      const hue = 0.02 + Math.random() * 0.06; // narrow orange-red range
      const color = new THREE.Color().setHSL(hue, 1.0, 0.5 + Math.random() * 0.3);

      const particle: FireParticle = {
        position: new THREE.Vector3(
          fireZone.position.x + Math.cos(angle) * dist,
          fireZone.position.y + Math.random() * 3 * fireZone.intensity,
          fireZone.position.z + Math.sin(angle) * dist
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.3,
          0.5 + Math.random() * 1.0,
          (Math.random() - 0.5) * 0.3
        ),
        life: maxLife,
        maxLife,
        size,
        color: color.clone(),
        pointSprite: null,
      };

      // Create fire particle as a point sprite
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));

      const material = new THREE.PointsMaterial({
        color: particle.color,
        size: size * 2,
        transparent: true,
        opacity: 0.8 * fireZone.intensity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });

      const pointSprite = new THREE.Points(geometry, material);
      pointSprite.position.copy(particle.position);
      this.fireGroup.add(pointSprite);

      particle.pointSprite = pointSprite;
      fireZone.fireParticles.push(particle);
    }
  }

  /**
   * Update fire particles: rise, flicker, and fade.
   */
  private updateFireParticles(fireZone: FireZone, delta: number): void {
    const time = Date.now() / 1000;

    fireZone.fireParticles = fireZone.fireParticles.filter((p) => {
      p.life -= delta;
      if (p.life <= 0) {
        this.removeParticleMesh(p.pointSprite);
        return false;
      }

      // Move upward with turbulence
      p.position.x += (p.velocity.x + Math.sin(time * 8 + p.position.z) * 0.1) * delta;
      p.position.y += p.velocity.y * delta;
      p.position.z += (p.velocity.z + Math.cos(time * 7 + p.position.x) * 0.1) * delta;

      // Update sprite
      if (p.pointSprite) {
        p.pointSprite.position.copy(p.position);

        // Flicker: oscillate opacity and size
        const lifeRatio = p.life / p.maxLife;
        const flicker = 0.5 + Math.sin(time * 15 + p.position.x * 3) * 0.5;
        const mat = p.pointSprite.material as THREE.PointsMaterial;
        mat.opacity = lifeRatio * flicker * fireZone.intensity;
        mat.size = p.size * 2 * (0.7 + flicker * 0.6);

        // Color shift toward yellow at peak, red at edges
        const heatFactor = flicker;
        mat.color.setHSL(0.02 + heatFactor * 0.05, 1.0, 0.4 + heatFactor * 0.4);
      }

      return true;
    });
  }

  // ─── Event System ────────────────────────────────────────────────────────

  private emitEvent(
    type: FireDamageEvent['type'],
    message: string,
    severity: FireDamageEvent['severity'],
    data?: Record<string, unknown>
  ): void {
    const event: FireDamageEvent = {
      id: `fire-evt-${++this.eventIdCounter}`,
      timestamp: Date.now(),
      type,
      message,
      severity,
      data,
    };

    this.events.push(event);
    this.eventListeners.forEach((listener) => listener(event));
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private removeParticleMesh(mesh: THREE.Object3D | null): void {
    if (!mesh) return;

    if (mesh instanceof THREE.Mesh) {
      this.smokeGroup.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    } else if (mesh instanceof THREE.Points) {
      this.fireGroup.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.PointsMaterial).dispose();
    }
  }

  private cleanupFireZone(fireZone: FireZone): void {
    // Remove all smoke meshes
    for (const p of fireZone.smokeParticles) {
      this.removeParticleMesh(p.mesh);
    }

    // Remove all fire sprites
    for (const p of fireZone.fireParticles) {
      this.removeParticleMesh(p.pointSprite);
    }

    fireZone.smokeParticles = [];
    fireZone.fireParticles = [];
  }

  // ─── Cleanup ─────────────────────────────────────────────────────────────

  public dispose(): void {
    // Clean up all fire zones
    for (const zone of this.fireZones.values()) {
      this.cleanupFireZone(zone);
    }

    this.fireGroup.traverse((obj) => {
      if (obj instanceof THREE.Points) {
        obj.geometry.dispose();
        (obj.material as THREE.PointsMaterial).dispose();
      }
    });

    this.smokeGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.fireZones.clear();
    this.structureHealth.clear();
    this.events = [];
    this.eventListeners = [];
  }
}

// ─── Singleton ─────────────────────────────────────────────────────────────

export const fireDamageSystem = new FireDamageSystem(new THREE.Group());
export default FireDamageSystem;