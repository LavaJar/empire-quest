// Siege Ladder System
// Manages attacker-placed ladders against castle walls, defender knock-down
// mechanics, wooden ladder geometry, and climbing access tracking.

import * as THREE from 'three';

// ─── Data Types ────────────────────────────────────────────────────────────

export interface SiegeLadder {
  id: string;
  position: THREE.Vector3;
  wallSegmentId: string;
  health: number; // 0-100
  isPlaced: boolean;
  isBeingKnocked: boolean;
  isDestroyed: boolean;
  mesh: THREE.Group;
}

export interface KnockAttempt {
  ladderId: string;
  damagePerTick: number;
  ticksRemaining: number;
  totalDamageDealt: number;
}

export interface LadderEvent {
  id: string;
  timestamp: number;
  type:
    | 'ladder_placed'
    | 'ladder_knock_started'
    | 'ladder_knocked_down'
    | 'ladder_removed'
    | 'ladder_destroyed';
  message: string;
  severity: 'info' | 'warning' | 'critical';
  data?: Record<string, unknown>;
}

export type LadderEventListener = (event: LadderEvent) => void;

// ─── Ladder Geometry Constants ─────────────────────────────────────────────

const LADDER_HEIGHT = 12; // units tall
const LADDER_WIDTH = 1.2; // distance between rails
const LADDER_DEPTH = 0.15; // thickness of rails
const RUNG_COUNT = 10;
const RUNG_WIDTH = 1.0;
const RUNG_DEPTH = 0.1;
const RUNG_THICKNESS = 0.08;
const LADDER_COLOR = 0x8B6914;
const RAIL_MATERIAL = new THREE.MeshStandardMaterial({
  color: LADDER_COLOR,
  roughness: 0.85,
  metalness: 0.05,
});
const RUNG_MATERIAL = new THREE.MeshStandardMaterial({
  color: LADDER_COLOR,
  roughness: 0.8,
  metalness: 0.05,
});

// ─── Siege Ladder System ──────────────────────────────────────────────────

export class SiegeLadderSystem {
  private ladders: Map<string, SiegeLadder> = new Map();
  private knockAttempts: Map<string, KnockAttempt> = new Map();
  private events: LadderEvent[] = [];
  private eventListeners: LadderEventListener[] = [];

  // Three.js groups
  private ladderGroup: THREE.Group;

  // Configuration
  private readonly KNOCK_DAMAGE_PER_SECOND = 15; // health lost per second during knock
  private readonly KNOCK_DURATION = 4; // seconds to knock down a ladder at full damage
  private readonly MAX_LADDERS_PER_WALL = 3;

  // ID counter
  private ladderIdCounter = 0;
  private eventIdCounter = 0;

  constructor(parentGroup: THREE.Group) {
    this.ladderGroup = new THREE.Group();
    this.ladderGroup.name = 'siege-ladders';
    parentGroup.add(this.ladderGroup);
  }

  // ─── Ladder Placement ───────────────────────────────────────────────────

  /**
   * Place a siege ladder against a wall segment.
   * Attackers position ladders to allow infantry to scale the walls.
   * Returns the ladder id on success, or null if placement is blocked.
   */
  public placeLadder(
    wallSegmentId: string,
    wallPosition: THREE.Vector3,
    wallFace: 'north' | 'south' | 'east' | 'west' = 'south'
  ): string | null {
    // Check if wall already has too many ladders
    const laddersAtWall = this.getLaddersAtWall(wallSegmentId);
    if (laddersAtWall.length >= this.MAX_LADDERS_PER_WALL) {
      return null;
    }

    const id = `ladder-${this.ladderIdCounter++}`;

    // Calculate ladder position: lean against the wall from the outside
    const ladderPosition = this.calculateLadderPosition(wallPosition, wallFace);

    // Build the ladder mesh
    const mesh = this.buildLadderMesh();
    mesh.position.copy(ladderPosition);

    const ladder: SiegeLadder = {
      id,
      position: ladderPosition.clone(),
      wallSegmentId,
      health: 100,
      isPlaced: true,
      isBeingKnocked: false,
      isDestroyed: false,
      mesh,
    };

    this.ladders.set(id, ladder);
    this.ladderGroup.add(mesh);

    this.emitEvent('ladder_placed', `Ladder placed against wall segment ${wallSegmentId}`, 'info', {
      ladderId: id,
      wallSegmentId,
      position: ladderPosition,
    });

    return id;
  }

  /**
   * Calculate the ladder's position leaning against the wall.
   * The base sits a short distance from the wall, angled upward.
   */
  private calculateLadderPosition(
    wallPosition: THREE.Vector3,
    wallFace: 'north' | 'south' | 'east' | 'west'
  ): THREE.Vector3 {
    const offset = 1.5; // distance from wall to ladder base
    let dx = 0;
    let dz = 0;

    switch (wallFace) {
      case 'north':
        dz = offset;
        break;
      case 'south':
        dz = -offset;
        break;
      case 'east':
        dx = offset;
        break;
      case 'west':
        dx = -offset;
        break;
    }

    return new THREE.Vector3(
      wallPosition.x + dx,
      wallPosition.y - LADDER_HEIGHT * 0.3,
      wallPosition.z + dz
    );
  }

  // ─── Ladder Mesh Builder ────────────────────────────────────────────────

  /**
   * Build a wooden ladder mesh: two vertical rails + horizontal rungs.
   * Returns a THREE.Group containing all ladder parts.
   */
  private buildLadderMesh(): THREE.Group {
    const group = new THREE.Group();

    // Two vertical rails
    const railGeometry = new THREE.BoxGeometry(LADDER_DEPTH, LADDER_HEIGHT, LADDER_DEPTH);

    const leftRail = new THREE.Mesh(railGeometry, RAIL_MATERIAL);
    leftRail.position.set(-LADDER_WIDTH / 2, LADDER_HEIGHT / 2, 0);
    leftRail.castShadow = true;
    leftRail.receiveShadow = true;
    group.add(leftRail);

    const rightRail = new THREE.Mesh(railGeometry, RAIL_MATERIAL);
    rightRail.position.set(LADDER_WIDTH / 2, LADDER_HEIGHT / 2, 0);
    rightRail.castShadow = true;
    rightRail.receiveShadow = true;
    group.add(rightRail);

    // Horizontal rungs
    const rungGeometry = new THREE.BoxGeometry(LADDER_WIDTH + 0.1, RUNG_THICKNESS, RUNG_DEPTH);
    const rungSpacing = LADDER_HEIGHT / (RUNG_COUNT + 1);

    for (let i = 1; i <= RUNG_COUNT; i++) {
      const rung = new THREE.Mesh(rungGeometry, RUNG_MATERIAL);
      rung.position.set(0, i * rungSpacing, 0);
      rung.castShadow = true;
      rung.receiveShadow = true;
      group.add(rung);
    }

    // Lean the ladder at an angle (top toward the wall, base away)
    group.rotation.x = -0.25; // ~14 degree lean

    return group;
  }

  // ─── Knock Down Mechanics ───────────────────────────────────────────────

  /**
   * Start a defender knock-down attempt on a ladder.
   * Defenders push and strike the ladder over time, dealing damage.
   * Returns false if the ladder is already being knocked or destroyed.
   */
  public knockLadder(ladderId: string): boolean {
    const ladder = this.ladders.get(ladderId);
    if (!ladder || ladder.isDestroyed || !ladder.isPlaced) {
      return false;
    }

    if (ladder.isBeingKnocked) {
      // Already being knocked — add more damage
      const attempt = this.knockAttempts.get(ladderId);
      if (attempt) {
        attempt.ticksRemaining = Math.max(attempt.ticksRemaining, this.KNOCK_DURATION);
      }
      return true;
    }

    ladder.isBeingKnocked = true;

    const attempt: KnockAttempt = {
      ladderId,
      damagePerTick: this.KNOCK_DAMAGE_PER_SECOND,
      ticksRemaining: this.KNOCK_DURATION,
      totalDamageDealt: 0,
    };

    this.knockAttempts.set(ladderId, attempt);

    this.emitEvent('ladder_knock_started', `Defenders are knocking ladder ${ladderId}!`, 'warning', {
      ladderId,
      wallSegmentId: ladder.wallSegmentId,
    });

    return true;
  }

  /**
   * Instantly destroy a ladder (e.g., from a direct trebuchet hit or fire).
   */
  public destroyLadder(ladderId: string): boolean {
    const ladder = this.ladders.get(ladderId);
    if (!ladder || ladder.isDestroyed) {
      return false;
    }

    ladder.isDestroyed = true;
    ladder.isPlaced = false;
    ladder.isBeingKnocked = false;
    ladder.health = 0;

    // Tilt the ladder mesh to the ground
    ladder.mesh.rotation.x = -Math.PI / 2 + 0.1;
    ladder.mesh.position.y = 0.15;

    // Darken the mesh to indicate destruction
    ladder.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const mat = child.material as THREE.MeshStandardMaterial;
        mat.color.set(0x4a3510);
        mat.roughness = 0.95;
      }
    });

    this.knockAttempts.delete(ladderId);

    this.emitEvent('ladder_destroyed', `Ladder ${ladderId} destroyed!`, 'critical', {
      ladderId,
      wallSegmentId: ladder.wallSegmentId,
    });

    return true;
  }

  /**
   * Remove a ladder entirely from the system (clean up mesh and data).
   */
  public removeLadder(ladderId: string): boolean {
    const ladder = this.ladders.get(ladderId);
    if (!ladder) {
      return false;
    }

    this.ladderGroup.remove(ladder.mesh);

    // Dispose geometry and materials
    ladder.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        // Do not dispose shared materials (RAIL_MATERIAL, RUNG_MATERIAL)
      }
    });

    this.knockAttempts.delete(ladderId);
    this.ladders.delete(ladderId);

    this.emitEvent('ladder_removed', `Ladder ${ladderId} removed`, 'info', {
      ladderId,
      wallSegmentId: ladder.wallSegmentId,
    });

    return true;
  }

  // ─── Query Methods ──────────────────────────────────────────────────────

  /**
   * Get all ladders placed against a specific wall segment.
   */
  public getLaddersAtWall(wallSegmentId: string): SiegeLadder[] {
    return Array.from(this.ladders.values()).filter(
      (l) => l.wallSegmentId === wallSegmentId && l.isPlaced && !l.isDestroyed
    );
  }

  /**
   * Get all active (placed and not destroyed) ladders.
   */
  public getActiveLadders(): SiegeLadder[] {
    return Array.from(this.ladders.values()).filter(
      (l) => l.isPlaced && !l.isDestroyed
    );
  }

  /**
   * Get a specific ladder by id.
   */
  public getLadder(id: string): SiegeLadder | undefined {
    return this.ladders.get(id);
  }

  /**
   * Get all ladders (including destroyed ones).
   */
  public getAllLadders(): SiegeLadder[] {
    return Array.from(this.ladders.values());
  }

  /**
   * Get ladders that are currently being knocked down.
   */
  public getKnockedLadders(): SiegeLadder[] {
    return Array.from(this.ladders.values()).filter(
      (l) => l.isBeingKnocked && !l.isDestroyed
    );
  }

  /**
   * Get the count of active ladders.
   */
  public getActiveLadderCount(): number {
    return this.getActiveLadders().length;
  }

  /**
   * Get recent ladder events.
   */
  public getEvents(): LadderEvent[] {
    return [...this.events];
  }

  /**
   * Subscribe to ladder events.
   */
  public onEvent(listener: LadderEventListener): () => void {
    this.eventListeners.push(listener);
    return () => {
      this.eventListeners = this.eventListeners.filter((l) => l !== listener);
    };
  }

  // ─── Animation Update ───────────────────────────────────────────────────

  /**
   * Update all ladders each frame.
   * Processes knock-down damage, visual sway, and cleanup.
   */
  public update(delta: number): void {
    // Process knock-down attempts
    for (const [ladderId, attempt] of this.knockAttempts.entries()) {
      const ladder = this.ladders.get(ladderId);
      if (!ladder || ladder.isDestroyed) {
        this.knockAttempts.delete(ladderId);
        continue;
      }

      attempt.ticksRemaining -= delta;
      const damageThisTick = attempt.damagePerTick * delta;
      attempt.totalDamageDealt += damageThisTick;

      ladder.health = Math.max(0, ladder.health - damageThisTick);

      // Visual: sway the ladder during knock attempt
      const swayAmount = (1 - ladder.health / 100) * 0.15;
      const time = Date.now() / 1000;
      ladder.mesh.rotation.z = Math.sin(time * 5) * swayAmount;

      // Ladder knocked down
      if (ladder.health <= 0) {
        this.destroyLadder(ladderId);
        this.emitEvent(
          'ladder_knocked_down',
          `Ladder ${ladderId} knocked down!`,
          'critical',
          {
            ladderId,
            wallSegmentId: ladder.wallSegmentId,
            totalDamage: attempt.totalDamageDealt,
          }
        );
      }
    }

    // Remove expired knock attempts
    for (const [ladderId, attempt] of this.knockAttempts.entries()) {
      if (attempt.ticksRemaining <= 0) {
        const ladder = this.ladders.get(ladderId);
        if (ladder) {
          ladder.isBeingKnocked = false;
          // Reset sway
          ladder.mesh.rotation.z = 0;
        }
        this.knockAttempts.delete(ladderId);
      }
    }
  }

  // ─── Event System ───────────────────────────────────────────────────────

  private emitEvent(
    type: LadderEvent['type'],
    message: string,
    severity: LadderEvent['severity'],
    data?: Record<string, unknown>
  ): void {
    const event: LadderEvent = {
      id: `ladder-evt-${++this.eventIdCounter}`,
      timestamp: Date.now(),
      type,
      message,
      severity,
      data,
    };

    this.events.push(event);
    this.eventListeners.forEach((listener) => listener(event));
  }

  // ─── Cleanup ─────────────────────────────────────────────────────────────

  public dispose(): void {
    this.ladderGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        // Shared materials are not disposed here
      }
    });

    this.ladders.clear();
    this.knockAttempts.clear();
    this.events = [];
    this.eventListeners = [];
  }
}

// ─── Singleton ─────────────────────────────────────────────────────────────

export const siegeLadderSystem = new SiegeLadderSystem(new THREE.Group());
export default SiegeLadderSystem;