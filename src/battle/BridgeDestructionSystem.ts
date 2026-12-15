// ============================================================
// Empire Quest - Bridge Destruction System
// ============================================================
// Bridges have condition (0-100%), degrade from heavy use,
// weather, sabotage, and combat. At critical levels they
// collapse, cutting off supply lines and armies.
// ============================================================

import * as THREE from 'three';

export interface BridgeSegment {
  id: string;
  health: number; // 0-100
  position: THREE.Vector3;
  size: THREE.Vector3;
  mesh: THREE.Mesh | null;
  debrisMeshes: THREE.Mesh[];
  isCollapsed: boolean;
  isOnFire: boolean;
  fireTimer: number; // seconds remaining
}

export interface BridgeData {
  id: string;
  name: string;
  segments: BridgeSegment[];
  overallCondition: number; // 0-100
  maxLoad: number; // max convoy/army weight
  currentLoad: number; // current weight on bridge
  age: number; // days since built
  lastRepair: number; // tick of last repair
  collapseProgress: number; // 0-1, visual shake/crack buildup
  isCollapsed: boolean;
  isOnFire: boolean;
  smokeParticles: SmokeParticle[];
}

export interface SmokeParticle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number; // seconds remaining
  maxLife: number;
  size: number;
  mesh: THREE.Mesh | null;
}

export interface BridgeDamageEvent {
  bridgeId: string;
  segmentId?: string;
  damage: number;
  cause: 'combat' | 'siege' | 'sabotage' | 'age' | 'weather' | 'overload';
  tick: number;
}

export interface BridgeCallbacks {
  onDamage: (event: BridgeDamageEvent) => void;
  onCollapse: (bridgeId: string) => void;
  onRepair: (bridgeId: string, newCondition: number) => void;
}

export class BridgeDestructionSystem {
  private bridges: Map<string, BridgeData> = new Map();
  private callbacks?: BridgeCallbacks;
  private scene?: THREE.Scene;

  setCallbacks(cb: BridgeCallbacks) {
    this.callbacks = cb;
  }

  setScene(scene: THREE.Scene) {
    this.scene = scene;
  }

  /** Create a new bridge with segments */
  createBridge(
    id: string,
    name: string,
    segments: {
      position: { x: number; y: number; z: number };
      size: { x: number; y: number; z: number };
    }[],
    maxLoad: number = 500
  ): BridgeData {
    const bridge: BridgeData = {
      id,
      name,
      segments: segments.map((s, i) => ({
        id: `${id}-seg-${i}`,
        health: 100,
        position: new THREE.Vector3(s.position.x, s.position.y, s.position.z),
        size: new THREE.Vector3(s.size.x, s.size.y, s.size.z),
        mesh: null,
        debrisMeshes: [],
        isCollapsed: false,
        isOnFire: false,
        fireTimer: 0,
      })),
      overallCondition: 100,
      maxLoad,
      currentLoad: 0,
      age: 0,
      lastRepair: 0,
      collapseProgress: 0,
      isCollapsed: false,
      isOnFire: false,
      smokeParticles: [],
    };

    this.bridges.set(id, bridge);
    this.buildMeshes(bridge);
    return bridge;
  }

  /** Build Three.js meshes for all segments */
  private buildMeshes(bridge: BridgeData): void {
    for (const seg of bridge.segments) {
      // Main bridge segment (stone/wood)
      const geometry = new THREE.BoxGeometry(
        seg.size.x,
        seg.size.y,
        seg.size.z
      );
      const material = new THREE.MeshStandardMaterial({
        color: 0x8B7355, // stone/wood color
        roughness: 0.8,
        metalness: 0.1,
      });
      seg.mesh = new THREE.Mesh(geometry, material);
      seg.mesh.position.copy(seg.position);
      seg.mesh.castShadow = true;
      seg.mesh.receiveShadow = true;

      if (this.scene) {
        this.scene.add(seg.mesh);
      }
    }
  }

  /** Damage a specific segment or the bridge overall */
  damageSegment(
    bridgeId: string,
    segmentId: string | null,
    damage: number,
    cause: BridgeDamageEvent['cause'],
    tick: number
  ): void {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge || bridge.isCollapsed) return;

    const event: BridgeDamageEvent = { bridgeId, segmentId: segmentId ?? undefined, damage, cause, tick };

    if (segmentId) {
      const seg = bridge.segments.find((s) => s.id === segmentId);
      if (seg && !seg.isCollapsed) {
        seg.health = Math.max(0, seg.health - damage);

        // Update mesh color based on health
        if (seg.mesh) {
          const healthRatio = seg.health / 100;
          const mat = seg.mesh.material as THREE.MeshStandardMaterial;
          mat.color.setRGB(
            0.55 * healthRatio + 0.3 * (1 - healthRatio),
            0.45 * healthRatio + 0.15 * (1 - healthRatio),
            0.33 * healthRatio + 0.05 * (1 - healthRatio)
          );

          // Crumbling visual at low health
          if (seg.health < 30) {
            seg.mesh.scale.setScalar(0.8 + (seg.health / 30) * 0.2);
          }
        }

        // Segment collapse
        if (seg.health <= 0) {
          this.collapseSegment(seg, bridge);
        }
      }
    } else {
      // Damage distributed across all segments
      const perSegment = damage / bridge.segments.length;
      for (const seg of bridge.segments) {
        if (!seg.isCollapsed) {
          seg.health = Math.max(0, seg.health - perSegment);
          if (seg.health <= 0) {
            this.collapseSegment(seg, bridge);
          }
        }
      }
    }

    // Update overall condition
    this.updateOverallCondition(bridge);

    // Fire effects
    if (bridge.isOnFire) {
      bridge.smokeParticles.push(
        ...this.spawnSmokeParticles(bridge, 2)
      );
    }

    this.callbacks?.onDamage(event);
  }

  /** Collapse a single segment */
  private collapseSegment(seg: BridgeSegment, bridge: BridgeData): void {
    seg.isCollapsed = true;

    // Hide solid mesh
    if (seg.mesh) {
      seg.mesh.visible = false;
    }

    // Spawn rubble debris
    const rubbleCount = 5 + Math.floor(Math.random() * 5);
    for (let i = 0; i < rubbleCount; i++) {
      const size = 0.1 + Math.random() * 0.3;
      const geometry = new THREE.DodecahedronGeometry(size);
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(0.08, 0.2, 0.3 + Math.random() * 0.2),
        roughness: 0.9,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        seg.position.x + (Math.random() - 0.5) * seg.size.x,
        seg.position.y - 0.2 - Math.random() * 0.5,
        seg.position.z + (Math.random() - 0.5) * seg.size.z
      );
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      mesh.castShadow = true;
      seg.debrisMeshes.push(mesh);

      if (this.scene) {
        this.scene.add(mesh);
      }
    }

    // Check if bridge is fully collapsed
    const collapsedCount = bridge.segments.filter((s) => s.isCollapsed).length;
    if (collapsedCount >= bridge.segments.length * 0.6) {
      bridge.isCollapsed = true;
      bridge.overallCondition = 0;
      this.callbacks?.onCollapse(bridge.id);
    }
  }

  /** Update overall bridge condition from segment health */
  private updateOverallCondition(bridge: BridgeData): void {
    if (bridge.segments.length === 0) {
      bridge.overallCondition = 0;
      return;
    }

    const avgHealth =
      bridge.segments.reduce((sum, s) => sum + s.health, 0) /
      bridge.segments.length;

    // Penalize for collapsed segments
    const collapsedRatio =
      bridge.segments.filter((s) => s.isCollapsed).length /
      bridge.segments.length;

    bridge.overallCondition = Math.max(
      0,
      avgHealth * (1 - collapsedRatio * 0.5)
    );
  }

  /** Age the bridge — natural degradation over time */
  ageBridge(bridgeId: string, daysElapsed: number, tick: number): void {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge || bridge.isCollapsed) return;

    bridge.age += daysElapsed;

    // Natural degradation: 0.1% per year of age
    const ageDegradation = bridge.age * 0.0001 * daysElapsed;

    // Overload degradation: extra wear when carrying heavy loads
    const overloadRatio = bridge.currentLoad / bridge.maxLoad;
    const overloadDegradation =
      overloadRatio > 0.8 ? (overloadRatio - 0.8) * 0.5 * daysElapsed : 0;

    const totalDegradation = ageDegradation + overloadDegradation;

    if (totalDegradation > 0) {
      this.damageSegment(
        bridgeId,
        null,
        totalDegradation,
        'age',
        tick
      );
    }
  }

  /** Repair the bridge */
  repair(
    bridgeId: string,
    repairAmount: number,
    tick: number
  ): { success: boolean; newCondition: number } {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge) return { success: false, newCondition: 0 };

    // Can't repair a fully collapsed bridge
    if (bridge.isCollapsed) {
      return { success: false, newCondition: 0 };
    }

    // Repair segments proportionally
    for (const seg of bridge.segments) {
      if (!seg.isCollapsed && seg.health < 100) {
        const oldHealth = seg.health;
        seg.health = Math.min(100, seg.health + repairAmount);

        // Restore mesh visuals
        if (seg.mesh) {
          const mat = seg.mesh.material as THREE.MeshStandardMaterial;
          mat.color.setRGB(
            0.55,
            0.45,
            0.33
          );
          seg.mesh.scale.setScalar(1);
        }
      }
    }

    bridge.lastRepair = tick;
    this.updateOverallCondition(bridge);

    this.callbacks?.onRepair(bridgeId, bridge.overallCondition);

    return {
      success: true,
      newCondition: bridge.overallCondition,
    };
  }

  /** Set bridge load (armies/convoys crossing) */
  setLoad(bridgeId: string, load: number): void {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge) return;
    bridge.currentLoad = Math.max(0, load);
  }

  /** Ignite the bridge (from siege fire, arrows, etc.) */
  ignite(bridgeId: string, duration: number = 30): void {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge || bridge.isCollapsed) return;

    bridge.isOnFire = true;

    // Spawn initial smoke
    bridge.smokeParticles.push(...this.spawnSmokeParticles(bridge, 5));
  }

  /** Spawn smoke particles above the bridge */
  private spawnSmokeParticles(
    bridge: BridgeData,
    count: number
  ): SmokeParticle[] {
    const particles: SmokeParticle[] = [];

    for (let i = 0; i < count; i++) {
      const seg =
        bridge.segments[Math.floor(Math.random() * bridge.segments.length)];
      if (!seg) continue;

      const maxLife = 2 + Math.random() * 3;
      const particle: SmokeParticle = {
        position: new THREE.Vector3(
          seg.position.x + (Math.random() - 0.5) * seg.size.x,
          seg.position.y + seg.size.y / 2,
          seg.position.z + (Math.random() - 0.5) * seg.size.z
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.1,
          0.2 + Math.random() * 0.3,
          (Math.random() - 0.5) * 0.1
        ),
        life: maxLife,
        maxLife,
        size: 0.3 + Math.random() * 0.5,
        mesh: null,
      };

      // Create smoke mesh
      const geometry = new THREE.SphereGeometry(particle.size, 6, 6);
      const material = new THREE.MeshBasicMaterial({
        color: 0x333333,
        transparent: true,
        opacity: 0.6,
      });
      particle.mesh = new THREE.Mesh(geometry, material);
      particle.mesh.position.copy(particle.position);

      if (this.scene) {
        this.scene.add(particle.mesh);
      }

      particles.push(particle);
    }

    return particles;
  }

  /** Update smoke particles and fire effects */
  update(bridgeId: string, delta: number): void {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge) return;

    // Update smoke particles
    bridge.smokeParticles = bridge.smokeParticles.filter((p) => {
      p.life -= delta;
      if (p.life <= 0) {
        if (p.mesh && this.scene) {
          this.scene.remove(p.mesh);
        }
        return false;
      }

      // Move particle
      p.position.add(p.velocity.clone().multiplyScalar(delta));

      // Fade out
      if (p.mesh && p.mesh.material instanceof THREE.MeshBasicMaterial) {
        const lifeRatio = p.life / p.maxLife;
        p.mesh.material.opacity = lifeRatio * 0.6;
        p.mesh.scale.setScalar(1 + (1 - lifeRatio) * 0.5);
      }

      return true;
    });

    // Fire damage over time
    if (bridge.isOnFire) {
      // Fire damages segments
      for (const seg of bridge.segments) {
        if (!seg.isCollapsed && seg.health > 0) {
          seg.health -= delta * 0.5; // 0.5 health/sec from fire
          if (seg.health <= 0) {
            this.collapseSegment(seg, bridge);
          }
        }
      }
      this.updateOverallCondition(bridge);

      // Spawn new smoke periodically
      if (Math.random() < delta * 2) {
        bridge.smokeParticles.push(
          ...this.spawnSmokeParticles(bridge, 1)
        );
      }
    }
  }

  /** Get bridge data */
  getBridge(bridgeId: string): BridgeData | undefined {
    return this.bridges.get(bridgeId);
  }

  /** Get all bridges */
  getAllBridges(): BridgeData[] {
    return Array.from(this.bridges.values());
  }

  /** Get collapsed bridges */
  getCollapsedBridges(): BridgeData[] {
    return Array.from(this.bridges.values()).filter(
      (b) => b.isCollapsed
    );
  }

  /** Destroy bridge and clean up meshes */
  destroyBridge(bridgeId: string): void {
    const bridge = this.bridges.get(bridgeId);
    if (!bridge) return;

    for (const seg of bridge.segments) {
      if (seg.mesh && this.scene) {
        this.scene.remove(seg.mesh);
      }
      for (const debris of seg.debrisMeshes) {
        if (this.scene) {
          this.scene.remove(debris);
        }
      }
    }
    for (const p of bridge.smokeParticles) {
      if (p.mesh && this.scene) {
        this.scene.remove(p.mesh);
      }
    }

    this.bridges.delete(bridgeId);
  }
}

// --- Singleton ---
export const bridgeDestructionSystem = new BridgeDestructionSystem();