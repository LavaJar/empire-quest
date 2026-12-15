// Castle Destruction System
// Manages procedural castle wall destruction with particle effects,
// rubble generation, breach detection, and gate collapse mechanics.

import * as THREE from 'three';
import { DamageStage } from './BattleTypes';

// ─── Data Types ────────────────────────────────────────────────────────────

export interface WallSegmentData {
  id: string;
  position: THREE.Vector3;
  size: { width: number; height: number; depth: number };
  health: number;
  maxHealth: number;
  state: 'intact' | 'crumbling' | 'destroyed';
  damageStage: DamageStage;
  mesh: THREE.Mesh;
  rubbleMesh: THREE.Group | null;
  adjacentIds: string[];
  wallFace: 'north' | 'south' | 'east' | 'west';
}

export interface BreachPoint {
  id: string;
  position: THREE.Vector3;
  destroyedSegmentIds: string[];
  createdAt: number;
  wallFace: 'north' | 'south' | 'east' | 'west';
}

export interface GateData {
  id: string;
  position: THREE.Vector3;
  health: number;
  maxHealth: number;
  collapsed: boolean;
  mesh: THREE.Group | THREE.Mesh;
}

export interface DebrisParticle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  lifetime: number;
  maxLifetime: number;
  size: number;
  color: THREE.Color;
  rotationSpeed: THREE.Vector3;
}

export interface SiegeEvent {
  id: string;
  timestamp: number;
  type:
    | 'trebuchet_hit'
    | 'wall_damage'
    | 'wall_breach'
    | 'gate_damage'
    | 'gate_collapse'
    | 'siege_engine_repair'
    | 'siege_engine_deployed'
    | 'segment_crumble';
  message: string;
  severity: 'info' | 'warning' | 'critical';
  data?: Record<string, unknown>;
}

export type SiegeEventListener = (event: SiegeEvent) => void;

// ─── Stone Material Presets ────────────────────────────────────────────────

const STONE_COLORS = [0x8b8680, 0x7a7570, 0x6b6560, 0x9a9590, 0x5c5750];
const RUBBLE_COLORS = [0x8b8680, 0x7a7570, 0x6b6560, 0x808080, 0x706b65];

// ─── Castle Destruction System ─────────────────────────────────────────────

export class CastleDestructionSystem {
  private segments: Map<string, WallSegmentData> = new Map();
  private gates: Map<string, GateData> = new Map();
  private breaches: BreachPoint[] = [];
  private events: SiegeEvent[] = [];
  private eventListeners: SiegeEventListener[] = [];

  // Three.js groups
  private wallGroup: THREE.Group;
  private rubbleGroup: THREE.Group;
  private particleGroup: THREE.Group;
  private breachMarkerGroup: THREE.Group;

  // Active particle systems
  private activeParticles: Map<string, DebrisParticle[]> = new Map();
  private dustClouds: THREE.Points[] = [];

  // Configuration
  private readonly CRUMBLE_THRESHOLD = 30; // Health % at which crumbling begins
  private readonly BREACH_MIN_ADJACENT = 3; // Min adjacent destroyed segments for a breach
  private readonly ADJACENCY_RADIUS = 6; // Units within which segments are considered adjacent

  // Event ID counter
  private eventIdCounter = 0;
  private segmentIdCounter = 0;

  constructor(parentGroup: THREE.Group) {
    this.wallGroup = new THREE.Group();
    this.wallGroup.name = 'destruction-walls';
    this.rubbleGroup = new THREE.Group();
    this.rubbleGroup.name = 'destruction-rubble';
    this.particleGroup = new THREE.Group();
    this.particleGroup.name = 'destruction-particles';
    this.breachMarkerGroup = new THREE.Group();
    this.breachMarkerGroup.name = 'destruction-breaches';

    parentGroup.add(this.wallGroup);
    parentGroup.add(this.rubbleGroup);
    parentGroup.add(this.particleGroup);
    parentGroup.add(this.breachMarkerGroup);
  }

  // ─── Wall Segment Management ────────────────────────────────────────────

  /**
   * Add a wall segment to the destruction system.
   * Creates a solid mesh and registers it for damage tracking.
   */
  public addWallSegment(
    position: THREE.Vector3,
    size: { width: number; height: number; depth: number },
    options?: { wallFace?: 'north' | 'south' | 'east' | 'west'; health?: number }
  ): string {
    const id = `seg-${this.segmentIdCounter++}`;
    const health = options?.health ?? 100;

    // Create solid wall mesh
    const geometry = new THREE.BoxGeometry(size.width, size.height, size.depth);
    const color = STONE_COLORS[Math.floor(Math.random() * STONE_COLORS.length)];
    const material = new THREE.MeshStandardMaterial({
      color: color,
      roughness: 0.75,
      metalness: 0.15,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.segmentId = id;
    this.wallGroup.add(mesh);

    // Find adjacent segments
    const adjacentIds = this.findAdjacentSegments(position);

    const segment: WallSegmentData = {
      id,
      position: position.clone(),
      size,
      health,
      maxHealth: 100,
      state: 'intact',
      damageStage: 'intact',
      mesh,
      rubbleMesh: null,
      adjacentIds,
      wallFace: options?.wallFace ?? 'south',
    };

    this.segments.set(id, segment);

    // Update adjacency for existing neighbors
    adjacentIds.forEach((adjId) => {
      const neighbor = this.segments.get(adjId);
      if (neighbor && !neighbor.adjacentIds.includes(id)) {
        neighbor.adjacentIds.push(id);
      }
    });

    return id;
  }

  /**
   * Damage a wall segment by the given amount.
   * Triggers visual crumbling when health drops below threshold.
   * Triggers destruction and breach check when health reaches 0.
   */
  public damageSegment(segmentId: string, amount: number): SiegeEvent[] {
    const segment = this.segments.get(segmentId);
    if (!segment) return [];

    const oldHealth = segment.health;
    const newHealth = Math.max(0, segment.health - amount);
    const oldStage = this.getDamageStage(oldHealth);
    const newStage = this.getDamageStage(newHealth);

    segment.health = newHealth;
    segment.damageStage = newStage;

    const events: SiegeEvent[] = [];

    // Visual damage update
    this.updateSegmentVisuals(segment);

    // Check state transitions
    if (oldStage === 'intact' && newStage !== 'intact') {
      segment.state = 'crumbling';
      this.spawnDebrisParticles(segment, 'light');
      events.push(this.createEvent('wall_damage', `Wall segment ${segmentId} damaged! (${Math.round(newHealth)}% remaining)`, 'warning', { segmentId, health: newHealth }));
    }

    if (oldHealth > this.CRUMBLE_THRESHOLD && newHealth <= this.CRUMBLE_THRESHOLD) {
      // Segment begins to crumble
      this.triggerCrumble(segment);
      events.push(this.createEvent('segment_crumble', `Wall segment ${segmentId} is crumbling!`, 'critical', { segmentId }));
    }

    if (oldHealth > 0 && newHealth <= 0) {
      // Segment destroyed
      segment.state = 'destroyed';
      this.triggerDestruction(segment);
      events.push(this.createEvent('wall_damage', `Wall segment ${segmentId} destroyed!`, 'critical', { segmentId }));

      // Check for breach
      const breach = this.checkBreach(segment);
      if (breach) {
        events.push(this.createEvent('wall_breach', `BREACH DETECTED on ${breach.wallFace} wall!`, 'critical', { breachId: breach.id }));
      }
    }

    return events;
  }

  /**
   * Add a gate to the destruction system.
   */
  public addGate(
    id: string,
    position: THREE.Vector3,
    mesh: THREE.Group | THREE.Mesh
  ): void {
    this.gates.set(id, {
      id,
      position: position.clone(),
      health: 100,
      maxHealth: 100,
      collapsed: false,
      mesh,
    });
  }

  /**
   * Damage a gate. When health reaches 0, it collapses and creates a breach.
   */
  public damageGate(gateId: string, amount: number): SiegeEvent[] {
    const gate = this.gates.get(gateId);
    if (!gate) return [];

    const oldHealth = gate.health;
    gate.health = Math.max(0, gate.health - amount);

    const events: SiegeEvent[] = [];

    // Visual gate damage
    this.updateGateVisuals(gate);

    if (oldHealth > 0 && gate.health <= 0) {
      gate.collapsed = true;
      this.triggerGateCollapse(gate);

      // Create a breach at the gate position
      const breach: BreachPoint = {
        id: `breach-gate-${gateId}`,
        position: gate.position.clone(),
        destroyedSegmentIds: [gateId],
        createdAt: Date.now(),
        wallFace: 'south',
      };
      this.breaches.push(breach);
      this.spawnBreachMarker(breach);

      events.push(this.createEvent('gate_collapse', `Gate ${gateId} has collapsed!`, 'critical', { gateId }));
    } else {
      events.push(this.createEvent('gate_damage', `Gate ${gateId} hit! (${Math.round(gate.health)}% remaining)`, 'warning', { gateId, health: gate.health }));
    }

    return events;
  }

  // ─── Query Methods ──────────────────────────────────────────────────────

  /**
   * Get all breach points.
   */
  public getBreaches(): BreachPoint[] {
    return [...this.breaches];
  }

  /**
   * Get all wall segments.
   */
  public getAllSegments(): WallSegmentData[] {
    return Array.from(this.segments.values());
  }

  /**
   * Get a specific wall segment.
   */
  public getSegment(id: string): WallSegmentData | undefined {
    return this.segments.get(id);
  }

  /**
   * Get all gates.
   */
  public getAllGates(): GateData[] {
    return Array.from(this.gates.values());
  }

  /**
   * Get overall wall integrity as a percentage (0-100).
   */
  public getWallIntegrity(): number {
    const segments = Array.from(this.segments.values());
    if (segments.length === 0) return 100;
    const totalHealth = segments.reduce((sum, s) => sum + s.health, 0);
    const totalMaxHealth = segments.reduce((sum, s) => sum + s.maxHealth, 0);
    return (totalHealth / totalMaxHealth) * 100;
  }

  /**
   * Get overall gate integrity as a percentage (0-100).
   */
  public getGateIntegrity(): number {
    const gateList = Array.from(this.gates.values());
    if (gateList.length === 0) return 100;
    const totalHealth = gateList.reduce((sum, g) => sum + g.health, 0);
    const totalMaxHealth = gateList.reduce((sum, g) => sum + g.maxHealth, 0);
    return (totalHealth / totalMaxHealth) * 100;
  }

  /**
   * Get recent siege events.
   */
  public getEvents(): SiegeEvent[] {
    return [...this.events];
  }

  /**
   * Get the last N events.
   */
  public getRecentEvents(count: number): SiegeEvent[] {
    return this.events.slice(-count);
  }

  /**
   * Subscribe to siege events.
   */
  public onEvent(listener: SiegeEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      this.eventListeners = this.eventListeners.filter((l) => l !== listener);
    };
  }

  // ─── Repair ──────────────────────────────────────────────────────────────

  /**
   * Repair a wall segment by the given amount.
   */
  public repairSegment(segmentId: string, amount: number): void {
    const segment = this.segments.get(segmentId);
    if (!segment || segment.state === 'destroyed') return;

    segment.health = Math.min(segment.maxHealth, segment.health + amount);
    segment.damageStage = this.getDamageStage(segment.health);

    if (segment.health > this.CRUMBLE_THRESHOLD && segment.state === 'crumbling') {
      segment.state = 'intact';
    }

    this.updateSegmentVisuals(segment);
  }

  /**
   * Repair a gate by the given amount.
   */
  public repairGate(gateId: string, amount: number): void {
    const gate = this.gates.get(gateId);
    if (!gate || gate.collapsed) return;

    gate.health = Math.min(gate.maxHealth, gate.health + amount);
    this.updateGateVisuals(gate);
  }

  // ─── Animation Update ───────────────────────────────────────────────────

  /**
   * Update all particle effects and animations. Call this each frame.
   */
  public update(delta: number): void {
    // Update debris particles
    for (const [key, particles] of this.activeParticles.entries()) {
      let allDead = true;
      for (const p of particles) {
        if (p.lifetime > 0) {
          allDead = false;
          p.lifetime -= delta;

          // Gravity
          p.velocity.y -= 9.8 * delta;

          // Update position
          p.position.x += p.velocity.x * delta;
          p.position.y += p.velocity.y * delta;
          p.position.z += p.velocity.z * delta;

          // Ground collision
          if (p.position.y < 0) {
            p.position.y = 0;
            p.velocity.y *= -0.3;
            p.velocity.x *= 0.8;
            p.velocity.z *= 0.8;
          }
        }
      }

      if (allDead) {
        this.activeParticles.delete(key);
      }
    }

    // Update dust clouds
    for (let i = this.dustClouds.length - 1; i >= 0; i--) {
      const cloud = this.dustClouds[i];
      const positions = cloud.geometry.attributes.position.array as Float32Array;
      const colors = cloud.geometry.attributes.color?.array as Float32Array;

      let allFaded = true;
      for (let j = 0; j < positions.length / 3; j++) {
        // Expand outward
        const cx = positions[j * 3];
        const cy = positions[j * 3 + 1];
        const cz = positions[j * 3 + 2];
        const dist = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1;

        positions[j * 3] += (cx / dist) * delta * 2;
        positions[j * 3 + 1] += delta * 1.5;
        positions[j * 3 + 2] += (cz / dist) * delta * 2;

        // Fade out
        if (colors) {
          const fadeRate = delta * 0.5;
          colors[j * 3 + 3] = Math.max(0, (colors[j * 3 + 3] as number) - fadeRate);
          if (colors[j * 3 + 3] > 0) allFaded = false;
        }
      }

      cloud.geometry.attributes.position.needsUpdate = true;
      if (colors) cloud.geometry.attributes.color.needsUpdate = true;

      if (allFaded) {
        this.particleGroup.remove(cloud);
        cloud.geometry.dispose();
        (cloud.material as THREE.PointsMaterial).dispose();
        this.dustClouds.splice(i, 1);
      }
    }
  }

  // ─── Visual Effects ─────────────────────────────────────────────────────

  private updateSegmentVisuals(segment: WallSegmentData): void {
    const healthRatio = segment.health / segment.maxHealth;
    const material = segment.mesh.material as THREE.MeshStandardMaterial;

    // Color shift: intact = stone gray, damaged = darker with cracks
    const baseColor = new THREE.Color(STONE_COLORS[0]);
    const damagedColor = new THREE.Color(0x4a4540);
    const destroyedColor = new THREE.Color(0x2a2520);

    if (segment.state === 'destroyed') {
      material.color.copy(destroyedColor);
      material.opacity = 0.3;
      material.transparent = true;
    } else if (segment.state === 'crumbling') {
      material.color.copy(baseColor).lerp(damagedColor, 1 - healthRatio);
      material.roughness = 0.85;
    } else {
      // Intact - slight darkening based on damage
      const damageFactor = 1 - healthRatio;
      material.color.copy(baseColor).lerp(damagedColor, damageFactor * 0.5);
      material.roughness = 0.75 + damageFactor * 0.1;
    }

    // Scale y-axis down slightly for damaged segments
    if (segment.state === 'crumbling') {
      const scaleY = 0.7 + (healthRatio * 0.3);
      segment.mesh.scale.y = scaleY;
      segment.mesh.position.y = segment.position.y - (1 - scaleY) * segment.size.height * 0.5;
    }
  }

  private updateGateVisuals(gate: GateData): void {
    const healthRatio = gate.health / gate.maxHealth;

    if (gate.mesh instanceof THREE.Mesh) {
      const material = gate.mesh.material as THREE.MeshStandardMaterial;
      const baseColor = new THREE.Color(0x6b6560);
      const damagedColor = new THREE.Color(0x4a4035);
      material.color.copy(baseColor).lerp(damagedColor, 1 - healthRatio);
    } else {
      // Group - update children
      gate.mesh.children.forEach((child) => {
        if (child instanceof THREE.Mesh) {
          const material = child.material as THREE.MeshStandardMaterial;
          const baseColor = new THREE.Color(0x6b6560);
          const damagedColor = new THREE.Color(0x4a4035);
          material.color.copy(baseColor).lerp(damagedColor, 1 - healthRatio);
        }
      });
    }
  }

  private triggerCrumble(segment: WallSegmentData): void {
    // Spawn heavier debris
    this.spawnDebrisParticles(segment, 'heavy');
    this.spawnDustCloud(segment.position);
  }

  private triggerDestruction(segment: WallSegmentData): void {
    // Replace solid mesh with rubble
    this.replaceWithRubble(segment);

    // Spawn maximum debris
    this.spawnDebrisParticles(segment, 'massive');
    this.spawnDustCloud(segment.position);
  }

  private replaceWithRubble(segment: WallSegmentData): void {
    // Hide the solid mesh
    segment.mesh.visible = false;

    // Create rubble group
    const rubbleGroup = new THREE.Group();
    const rubbleCount = 8 + Math.floor(Math.random() * 6);

    for (let i = 0; i < rubbleCount; i++) {
      const rubbleSize = 0.3 + Math.random() * 0.8;
      const geometry = new THREE.DodecahedronGeometry(rubbleSize, 0);
      const color = RUBBLE_COLORS[Math.floor(Math.random() * RUBBLE_COLORS.length)];
      const material = new THREE.MeshStandardMaterial({
        color: color,
        roughness: 0.9,
        metalness: 0.05,
      });
      const rubble = new THREE.Mesh(geometry, material);

      // Scatter rubble around the segment's base
      rubble.position.set(
        segment.position.x + (Math.random() - 0.5) * segment.size.width * 0.6,
        0.2 + Math.random() * 0.5,
        segment.position.z + (Math.random() - 0.5) * segment.size.depth * 0.6
      );
      rubble.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      rubble.castShadow = true;
      rubble.receiveShadow = true;
      rubbleGroup.add(rubble);
    }

    this.rubbleGroup.add(rubbleGroup);
    segment.rubbleMesh = rubbleGroup;
  }

  private triggerGateCollapse(gate: GateData): void {
    // Animate gate collapse
    if (gate.mesh instanceof THREE.Group) {
      gate.mesh.children.forEach((child, index) => {
        if (child instanceof THREE.Mesh) {
          // Tilt each piece at a different angle
          child.rotation.z = (Math.random() - 0.5) * 0.8;
          child.rotation.x = (Math.random() - 0.5) * 0.3;
          child.position.y = Math.random() * 1.5;
        }
      });
    }

    // Spawn debris at gate position
    this.spawnDebrisParticlesAt(gate.position, 'massive');
    this.spawnDustCloud(gate.position);
  }

  private spawnDebrisParticles(segment: WallSegmentData, intensity: 'light' | 'heavy' | 'massive'): void {
    this.spawnDebrisParticlesAt(segment.position, intensity);
  }

  private spawnDebrisParticlesAt(position: THREE.Vector3, intensity: 'light' | 'heavy' | 'massive'): void {
    const count = intensity === 'light' ? 15 : intensity === 'heavy' ? 40 : 80;
    const particles: DebrisParticle[] = [];

    for (let i = 0; i < count; i++) {
      const size = intensity === 'massive' ? 0.2 + Math.random() * 0.6 : 0.1 + Math.random() * 0.3;
      const speed = intensity === 'massive' ? 5 + Math.random() * 8 : 2 + Math.random() * 4;

      particles.push({
        position: new THREE.Vector3(
          position.x + (Math.random() - 0.5) * 2,
          position.y + (Math.random() - 0.5) * 2,
          position.z + (Math.random() - 0.5) * 2
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          Math.random() * speed * 0.8,
          (Math.random() - 0.5) * speed
        ),
        lifetime: 1.5 + Math.random() * 2.5,
        maxLifetime: 1.5 + Math.random() * 2.5,
        size,
        color: new THREE.Color(RUBBLE_COLORS[Math.floor(Math.random() * RUBBLE_COLORS.length)]),
        rotationSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 5
        ),
      });
    }

    const key = `debris-${Date.now()}-${Math.random()}`;
    this.activeParticles.set(key, particles);
  }

  private spawnDustCloud(position: THREE.Vector3): void {
    const particleCount = 120;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 4);

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * 3;
      positions[i * 3] = position.x + Math.cos(angle) * radius;
      positions[i * 3 + 1] = position.y + Math.random() * 2;
      positions[i * 3 + 2] = position.z + Math.sin(angle) * radius;

      // Dust color with alpha
      colors[i * 4] = 0.6;
      colors[i * 4 + 1] = 0.55;
      colors[i * 4 + 2] = 0.45;
      colors[i * 4 + 3] = 0.4 + Math.random() * 0.3;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));

    const material = new THREE.PointsMaterial({
      size: 1.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const cloud = new THREE.Points(geometry, material);
    this.particleGroup.add(cloud);
    this.dustClouds.push(cloud);
  }

  private spawnBreachMarker(breach: BreachPoint): void {
    // Create a glowing red marker at the breach point
    const markerGeometry = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16);
    const markerMaterial = new THREE.MeshStandardMaterial({
      color: 0xff3333,
      emissive: 0xff2222,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.7,
    });
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.position.set(breach.position.x, 0.05, breach.position.z);
    marker.userData.breachId = breach.id;
    this.breachMarkerGroup.add(marker);

    // Add a vertical beam
    const beamGeometry = new THREE.CylinderGeometry(0.05, 0.05, 15, 8);
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: 0xff4444,
      transparent: true,
      opacity: 0.3,
    });
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.set(breach.position.x, 7.5, breach.position.z);
    beam.userData.breachId = breach.id;
    this.breachMarkerGroup.add(beam);
  }

  // ─── Breach Detection ───────────────────────────────────────────────────

  private checkBreach(destroyedSegment: WallSegmentData): BreachPoint | null {
    // Count adjacent destroyed segments (including the current one)
    const destroyedAdjacent = [destroyedSegment.id];

    for (const adjId of destroyedSegment.adjacentIds) {
      const neighbor = this.segments.get(adjId);
      if (neighbor && neighbor.state === 'destroyed') {
        destroyedAdjacent.push(adjId);
      }
    }

    if (destroyedAdjacent.length >= this.BREACH_MIN_ADJACENT) {
      // Check if a breach already exists for these segments
      const existingBreach = this.breaches.find((b) =>
        b.destroyedSegmentIds.some((id) => destroyedAdjacent.includes(id))
      );

      if (existingBreach) {
        // Expand existing breach
        existingBreach.destroyedSegmentIds.push(...destroyedAdjacent.filter(
          (id) => !existingBreach.destroyedSegmentIds.includes(id)
        ));
        return null;
      }

      // Create new breach
      const breach: BreachPoint = {
        id: `breach-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        position: destroyedSegment.position.clone(),
        destroyedSegmentIds: destroyedAdjacent,
        createdAt: Date.now(),
        wallFace: destroyedSegment.wallFace,
      };

      this.breaches.push(breach);
      this.spawnBreachMarker(breach);
      return breach;
    }

    return null;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private findAdjacentSegments(position: THREE.Vector3): string[] {
    const adjacent: string[] = [];

    for (const [id, segment] of this.segments.entries()) {
      const dist = position.distanceTo(segment.position);
      if (dist <= this.ADJACENCY_RADIUS && dist > 0) {
        adjacent.push(id);
      }
    }

    return adjacent;
  }

  private getDamageStage(health: number): DamageStage {
    if (health > 80) return 'intact';
    if (health > 60) return 'light';
    if (health > 40) return 'cracked';
    if (health > 20) return 'heavy';
    if (health > 0) return 'breached';
    return 'collapsed';
  }

  private createEvent(
    type: SiegeEvent['type'],
    message: string,
    severity: SiegeEvent['severity'],
    data?: Record<string, unknown>
  ): SiegeEvent {
    const event: SiegeEvent = {
      id: `evt-${++this.eventIdCounter}`,
      timestamp: Date.now(),
      type,
      message,
      severity,
      data,
    };

    this.events.push(event);

    // Notify listeners
    this.eventListeners.forEach((listener) => listener(event));

    return event;
  }

  // ─── Cleanup ─────────────────────────────────────────────────────────────

  public dispose(): void {
    this.wallGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.rubbleGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.particleGroup.traverse((obj) => {
      if (obj instanceof THREE.Points) {
        obj.geometry.dispose();
        (obj.material as THREE.PointsMaterial).dispose();
      }
    });
    this.breachMarkerGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });

    this.activeParticles.clear();
    this.dustClouds = [];
    this.segments.clear();
    this.gates.clear();
    this.breaches = [];
    this.events = [];
    this.eventListeners = [];
  }
}

export default CastleDestructionSystem;