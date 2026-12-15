// Multi-Tier Wall System
// Manages layered castle defenses with outer curtain wall, inner curtain wall,
// and keep/core structures. Supports tiered breach detection, cascading damage,
// and visual layering with Three.js meshes and particle effects.

import * as THREE from 'three';
import { DamageStage } from './BattleTypes';
import { WallSegmentData, BreachPoint, DebrisParticle, SiegeEvent, SiegeEventListener } from './CastleDestructionSystem';

// ─── Data Types ────────────────────────────────────────────────────────────

export interface WallTier {
  id: string;
  name: 'outer' | 'inner' | 'keep';
  health: number; // 0-100
  thickness: number;
  height: number;
  segments: WallSegmentData[];
  meshes: THREE.Group;
}

export interface MultiTierCastle {
  id: string;
  name: string;
  tiers: WallTier[];
  outerWallIntegrity: number;
  innerWallIntegrity: number;
  keepHealth: number;
  isOuterBreached: boolean;
  isInnerBreached: boolean;
  isKeepBreached: boolean;
}

export interface TierBreach {
  tier: 'outer' | 'inner' | 'keep';
  breachPoints: BreachPoint[];
  detectedAt: number;
}

// ─── Tier Material Presets ─────────────────────────────────────────────────

// Outer curtain wall — lighter stone
const OUTER_WALL_COLORS = [0x9E9E8E, 0xA8A898, 0x959585, 0xB0B0A0, 0x8F8F7F];
// Inner curtain wall — darker stone
const INNER_WALL_COLORS = [0x6B6B5E, 0x757568, 0x606055, 0x7A7A6D, 0x5E5E51];
// Keep — stone with gold accents
const KEEP_COLORS = [0x8B7355, 0x957D5E, 0x806A4A, 0xA08560, 0x7A6548];
// Gold accent color for keep trim
const GOLD_ACCENT_COLOR = 0xC5A55A;
// Rubble colors shared across all tiers
const RUBBLE_COLORS = [0x8b8680, 0x7a7570, 0x6b6560, 0x808080, 0x706b65];

// ─── Tier Configuration ────────────────────────────────────────────────────

const TIER_CONFIG = {
  outer: {
    segmentsPerFace: 6,
    segmentWidth: 5,
    segmentHeight: 8,
    segmentDepth: 2,
    thickness: 2,
    health: 80,
    colorPalette: OUTER_WALL_COLORS,
    zOffset: 0,
  },
  inner: {
    segmentsPerFace: 5,
    segmentWidth: 5,
    segmentHeight: 10,
    segmentDepth: 3,
    thickness: 3,
    health: 100,
    colorPalette: INNER_WALL_COLORS,
    zOffset: -5,
  },
  keep: {
    segmentsPerFace: 4,
    segmentWidth: 6,
    segmentHeight: 14,
    segmentDepth: 4,
    thickness: 4,
    health: 120,
    colorPalette: KEEP_COLORS,
    zOffset: -10,
  },
};

// ─── Multi-Tier Wall System ────────────────────────────────────────────────

export class MultiTierWallSystem {
  private castles: Map<string, MultiTierCastle> = new Map();
  private tierBreaches: Map<string, Map<'outer' | 'inner' | 'keep', TierBreach>> = new Map();
  private events: SiegeEvent[] = [];
  private eventListeners: SiegeEventListener[] = [];

  // Three.js groups
  private castleGroup: THREE.Group;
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

  // ID counters
  private eventIdCounter = 0;
  private segmentIdCounter = 0;
  private castleIdCounter = 0;

  constructor(parentGroup: THREE.Group) {
    this.castleGroup = new THREE.Group();
    this.castleGroup.name = 'multi-tier-castles';
    this.rubbleGroup = new THREE.Group();
    this.rubbleGroup.name = 'multi-tier-rubble';
    this.particleGroup = new THREE.Group();
    this.particleGroup.name = 'multi-tier-particles';
    this.breachMarkerGroup = new THREE.Group();
    this.breachMarkerGroup.name = 'multi-tier-breaches';

    parentGroup.add(this.castleGroup);
    parentGroup.add(this.rubbleGroup);
    parentGroup.add(this.particleGroup);
    parentGroup.add(this.breachMarkerGroup);
  }

  // ─── Castle Creation ────────────────────────────────────────────────────

  /**
   * Create a multi-tier castle with outer wall, inner wall, and keep.
   * Each tier is built as a ring of wall segments around the castle center.
   * Inner wall meshes are positioned slightly behind the outer wall,
   * and the keep is centered at the core.
   */
  public createCastle(
    name: string,
    options?: {
      position?: THREE.Vector3;
      outerWallHealth?: number;
      innerWallHealth?: number;
      keepHealth?: number;
    }
  ): MultiTierCastle {
    const id = `castle-${this.castleIdCounter++}`;
    const center = options?.position ?? new THREE.Vector3(0, 0, 0);

    const castleGroup = new THREE.Group();
    castleGroup.name = `${id}-castle`;
    castleGroup.position.copy(center);
    this.castleGroup.add(castleGroup);

    // Build each tier
    const tiers: WallTier[] = [];

    // Outer curtain wall
    const outerTier = this.buildTier(
      id,
      'outer',
      TIER_CONFIG.outer,
      options?.outerWallHealth ?? 80
    );
    castleGroup.add(outerTier.meshes);
    tiers.push(outerTier);

    // Inner curtain wall — positioned behind the outer wall
    const innerTier = this.buildTier(
      id,
      'inner',
      TIER_CONFIG.inner,
      options?.innerWallHealth ?? 100
    );
    castleGroup.add(innerTier.meshes);
    tiers.push(innerTier);

    // Keep/Core — centered, with gold accents
    const keepTier = this.buildTier(
      id,
      'keep',
      TIER_CONFIG.keep,
      options?.keepHealth ?? 120
    );
    castleGroup.add(keepTier.meshes);
    tiers.push(keepTier);

    // Add gold accent trim to keep
    this.addKeepGoldAccents(keepTier);

    // Compute initial integrity values
    const outerWallIntegrity = this.computeTierIntegrity(outerTier);
    const innerWallIntegrity = this.computeTierIntegrity(innerTier);
    const keepHealthValue = this.computeTierIntegrity(keepTier);

    const castle: MultiTierCastle = {
      id,
      name,
      tiers,
      outerWallIntegrity,
      innerWallIntegrity,
      keepHealth: keepHealthValue,
      isOuterBreached: false,
      isInnerBreached: false,
      isKeepBreached: false,
    };

    this.castles.set(id, castle);

    // Initialize breach tracking
    this.tierBreaches.set(id, new Map());

    return castle;
  }

  /**
   * Build a single tier of wall segments arranged in a rectangular ring.
   */
  private buildTier(
    castleId: string,
    tierName: 'outer' | 'inner' | 'keep',
    config: (typeof TIER_CONFIG)['outer'],
    health: number
  ): WallTier {
    const tierId = `${castleId}-${tierName}`;
    const tierGroup = new THREE.Group();
    tierGroup.name = `${tierId}-meshes`;

    const segments: WallSegmentData[] = [];
    const faces: ('north' | 'south' | 'east' | 'west')[] = ['north', 'east', 'south', 'west'];
    const colorPalette = config.colorPalette;

    // Determine the perimeter based on segments per face
    const halfPerimeter = (config.segmentsPerFace - 1) * config.segmentWidth * 0.5;

    for (const face of faces) {
      for (let i = 0; i < config.segmentsPerFace; i++) {
        // Skip corners to avoid double-placement (first and last on east/south)
        if ((face === 'east' || face === 'south') && (i === 0 || i === config.segmentsPerFace - 1)) {
          continue;
        }

        const localIndex = i - (i === 0 ? 0 : 0);
        const offset = (localIndex - (config.segmentsPerFace - 1) * 0.5) * config.segmentWidth;

        let x = 0;
        let z = 0;

        switch (face) {
          case 'north':
            x = offset;
            z = halfPerimeter + config.zOffset;
            break;
          case 'south':
            x = offset;
            z = -halfPerimeter + config.zOffset;
            break;
          case 'east':
            x = halfPerimeter + config.zOffset;
            z = offset;
            break;
          case 'west':
            x = -halfPerimeter - config.zOffset;
            z = offset;
            break;
        }

        const position = new THREE.Vector3(x, config.segmentHeight * 0.5, z);

        // Create wall segment mesh
        const geometry = new THREE.BoxGeometry(config.segmentWidth, config.segmentHeight, config.segmentDepth);
        const color = colorPalette[Math.floor(Math.random() * colorPalette.length)];
        const material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.75,
          metalness: 0.15,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(position);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.tier = tierName;
        mesh.userData.castleId = castleId;
        tierGroup.add(mesh);

        // Find adjacent segments
        const adjacentIds = this.findAdjacentInGroup(segments, position);

        const segment: WallSegmentData = {
          id: `seg-${this.segmentIdCounter++}`,
          position: position.clone(),
          size: {
            width: config.segmentWidth,
            height: config.segmentHeight,
            depth: config.segmentDepth,
          },
          health,
          maxHealth: health,
          state: 'intact',
          damageStage: 'intact',
          mesh,
          rubbleMesh: null,
          adjacentIds,
          wallFace: face,
        };

        segments.push(segment);

        // Update adjacency for existing neighbors
        adjacentIds.forEach((adjId) => {
          const neighbor = segments.find((s) => s.id === adjId);
          if (neighbor && !neighbor.adjacentIds.includes(segment.id)) {
            neighbor.adjacentIds.push(segment.id);
          }
        });
      }
    }

    return {
      id: tierId,
      name: tierName,
      health,
      thickness: config.thickness,
      height: config.segmentHeight,
      segments,
      meshes: tierGroup,
    };
  }

  /**
   * Add gold accent trim to the keep tier — decorative horizontal bands
   * and corner turrets that visually distinguish the keep.
   */
  private addKeepGoldAccents(keepTier: WallTier): void {
    const goldMaterial = new THREE.MeshStandardMaterial({
      color: GOLD_ACCENT_COLOR,
      roughness: 0.4,
      metalness: 0.6,
      emissive: 0x3a2a10,
      emissiveIntensity: 0.15,
    });

    // Horizontal gold bands at top and middle of keep
    const bandHeight = 0.4;
    const bandDepth = keepTier.segments[0]?.size.depth ?? 4;
    const bandWidth = 20;

    // Top band
    const topBandGeo = new THREE.BoxGeometry(bandWidth, bandHeight, bandDepth + 1);
    const topBand = new THREE.Mesh(topBandGeo, goldMaterial);
    topBand.position.set(0, keepTier.height + bandHeight * 0.5, 0);
    topBand.castShadow = true;
    topBand.receiveShadow = true;
    keepTier.meshes.add(topBand);

    // Middle band
    const midBandGeo = new THREE.BoxGeometry(bandWidth, bandHeight, bandDepth + 1);
    const midBand = new THREE.Mesh(midBandGeo, goldMaterial);
    midBand.position.set(0, keepTier.height * 0.5, 0);
    midBand.castShadow = true;
    midBand.receiveShadow = true;
    keepTier.meshes.add(midBand);

    // Corner turrets (small gold-capped towers at each corner)
    const turretRadius = 1.2;
    const turretHeight = 3;
    const cornerOffset = (keepTier.segments[0]?.size.width ?? 6) * 1.5;

    const corners = [
      new THREE.Vector3(cornerOffset, keepTier.height, cornerOffset),
      new THREE.Vector3(-cornerOffset, keepTier.height, cornerOffset),
      new THREE.Vector3(cornerOffset, keepTier.height, -cornerOffset),
      new THREE.Vector3(-cornerOffset, keepTier.height, -cornerOffset),
    ];

    for (const corner of corners) {
      // Turret base
      const turretGeo = new THREE.CylinderGeometry(turretRadius * 0.8, turretRadius, turretHeight, 12);
      const turretMat = new THREE.MeshStandardMaterial({
        color: KEEP_COLORS[0],
        roughness: 0.7,
        metalness: 0.15,
      });
      const turret = new THREE.Mesh(turretGeo, turretMat);
      turret.position.copy(corner);
      turret.position.y += turretHeight * 0.5;
      turret.castShadow = true;
      turret.receiveShadow = true;
      keepTier.meshes.add(turret);

      // Gold cap on turret
      const capGeo = new THREE.ConeGeometry(turretRadius * 1.1, 1.5, 12);
      const cap = new THREE.Mesh(capGeo, goldMaterial);
      cap.position.copy(corner);
      cap.position.y += turretHeight + 0.75;
      cap.castShadow = true;
      keepTier.meshes.add(cap);
    }
  }

  // ─── Tier Damage ────────────────────────────────────────────────────────

  /**
   * Damage a specific tier of the castle.
   * Distributes damage across the tier's segments.
   * When outer wall segments are destroyed, the inner wall behind them
   * is revealed (outer segments fade/removed from view).
   * Returns siege events for the damage applied.
   */
  public damageTier(
    castleId: string,
    tierName: 'outer' | 'inner' | 'keep',
    amount: number
  ): SiegeEvent[] {
    const castle = this.castles.get(castleId);
    if (!castle) return [];

    const tier = castle.tiers.find((t) => t.name === tierName);
    if (!tier) return [];

    const events: SiegeEvent[] = [];

    // Distribute damage across segments
    const intactSegments = tier.segments.filter((s) => s.state !== 'destroyed');
    if (intactSegments.length === 0) return [];

    // Find segments on the same face to concentrate damage (realistic siege)
    const targetFace = this.selectTargetFace(tier);
    const faceSegments = intactSegments.filter((s) => s.wallFace === targetFace);
    const damageTargets = faceSegments.length > 0 ? faceSegments : intactSegments;

    // Apply damage to each target segment
    const damagePerSegment = Math.ceil(amount / damageTargets.length);

    for (const segment of damageTargets) {
      const segEvents = this.damageSegment(castleId, tier, segment, damagePerSegment);
      events.push(...segEvents);
    }

    // Update castle integrity values
    this.updateCastleIntegrity(castle);

    // Check for tier breach
    const breached = this.checkTierBreach(castleId, tierName);
    if (breached) {
      events.push(
        this.createEvent(
          'wall_breach',
          `${tierName.charAt(0).toUpperCase() + tierName.slice(1)} wall BREACHED! Enemies may advance to the next tier.`,
          'critical',
          { castleId, tier: tierName }
        )
      );

      // When outer wall is breached, reveal inner wall
      if (tierName === 'outer' && !castle.isOuterBreached) {
        castle.isOuterBreached = true;
        this.revealInnerWall(castle);
        events.push(
          this.createEvent(
            'wall_breach',
            'Outer wall breached! Inner curtain wall is now exposed to enemy fire.',
            'critical',
            { castleId }
          )
        );
      }

      // When inner wall is breached, reveal keep
      if (tierName === 'inner' && !castle.isInnerBreached) {
        castle.isInnerBreached = true;
        this.revealKeep(castle);
        events.push(
          this.createEvent(
            'wall_breach',
            'Inner wall breached! The keep is now exposed!',
            'critical',
            { castleId }
          )
        );
      }

      if (tierName === 'keep' && !castle.isKeepBreached) {
        castle.isKeepBreached = true;
        events.push(
          this.createEvent(
            'wall_breach',
            'The keep has fallen! The castle is lost.',
            'critical',
            { castleId }
          )
        );
      }
    }

    return events;
  }

  /**
   * Select the target face for concentrated siege damage.
   * Prioritizes faces that already have damage (realistic siege behavior).
   */
  private selectTargetFace(tier: WallTier): 'north' | 'south' | 'east' | 'west' {
    const faces: ('north' | 'south' | 'east' | 'west')[] = ['north', 'south', 'east', 'west'];

    // Find the face with the lowest average health
    let weakestFace: 'north' | 'south' | 'east' | 'west' = 'south';
    let lowestAvgHealth = Infinity;

    for (const face of faces) {
      const faceSegments = tier.segments.filter((s) => s.wallFace === face);
      if (faceSegments.length === 0) continue;

      const avgHealth = faceSegments.reduce((sum, s) => sum + s.health, 0) / faceSegments.length;
      if (avgHealth < lowestAvgHealth) {
        lowestAvgHealth = avgHealth;
        weakestFace = face;
      }
    }

    return weakestFace;
  }

  /**
   * Damage an individual wall segment within a tier.
   */
  private damageSegment(
    castleId: string,
    tier: WallTier,
    segment: WallSegmentData,
    amount: number
  ): SiegeEvent[] {
    const oldHealth = segment.health;
    const newHealth = Math.max(0, segment.health - amount);
    const oldStage = this.getDamageStage(oldHealth);
    const newStage = this.getDamageStage(newHealth);

    segment.health = newHealth;
    segment.damageStage = newStage;

    const events: SiegeEvent[] = [];

    // Visual damage update
    this.updateSegmentVisuals(segment, tier.name);

    // Check state transitions
    if (oldStage === 'intact' && newStage !== 'intact') {
      segment.state = 'crumbling';
      this.spawnDebrisParticles(segment, 'light');
      events.push(
        this.createEvent(
          'wall_damage',
          `Wall segment ${segment.id} on ${tier.name} tier damaged! (${Math.round(newHealth)}% remaining)`,
          'warning',
          { segmentId: segment.id, tier: tier.name, health: newHealth }
        )
      );
    }

    if (oldHealth > this.CRUMBLE_THRESHOLD && newHealth <= this.CRUMBLE_THRESHOLD) {
      segment.state = 'crumbling';
      this.triggerCrumble(segment);
      events.push(
        this.createEvent(
          'segment_crumble',
          `Wall segment ${segment.id} on ${tier.name} tier is crumbling!`,
          'critical',
          { segmentId: segment.id, tier: tier.name }
        )
      );
    }

    if (oldHealth > 0 && newHealth <= 0) {
      segment.state = 'destroyed';
      this.triggerDestruction(segment);
      events.push(
        this.createEvent(
          'wall_damage',
          `Wall segment ${segment.id} on ${tier.name} tier destroyed!`,
          'critical',
          { segmentId: segment.id, tier: tier.name }
        )
      );

      // Spawn breach marker
      const breach: BreachPoint = {
        id: `breach-${castleId}-${tier.name}-${Date.now()}`,
        position: segment.position.clone(),
        destroyedSegmentIds: [segment.id],
        createdAt: Date.now(),
        wallFace: segment.wallFace,
      };
      this.spawnBreachMarker(breach, tier.name);

      // Store breach for this tier
      const castleBreaches = this.tierBreaches.get(castleId);
      if (castleBreaches) {
        const tierBreach = castleBreaches.get(tier.name);
        if (tierBreach) {
          tierBreach.breachPoints.push(breach);
        } else {
          castleBreaches.set(tier.name, {
            tier: tier.name,
            breachPoints: [breach],
            detectedAt: Date.now(),
          });
        }
      }
    }

    return events;
  }

  /**
   * When the outer wall is breached, fade out destroyed outer segments
   * to visually reveal the inner wall behind them.
   */
  private revealInnerWall(castle: MultiTierCastle): void {
    const outerTier = castle.tiers.find((t) => t.name === 'outer');
    if (!outerTier) return;

    outerTier.segments.forEach((segment) => {
      if (segment.state === 'destroyed') {
        const material = segment.mesh.material as THREE.MeshStandardMaterial;
        material.transparent = true;
        material.opacity = 0.15;
        material.depthWrite = false;
      }
    });
  }

  /**
   * When the inner wall is breached, fade out destroyed inner segments
   * to visually reveal the keep behind them.
   */
  private revealKeep(castle: MultiTierCastle): void {
    const innerTier = castle.tiers.find((t) => t.name === 'inner');
    if (!innerTier) return;

    innerTier.segments.forEach((segment) => {
      if (segment.state === 'destroyed') {
        const material = segment.mesh.material as THREE.MeshStandardMaterial;
        material.transparent = true;
        material.opacity = 0.1;
        material.depthWrite = false;
      }
    });
  }

  // ─── Query Methods ──────────────────────────────────────────────────────

  /**
   * Get the outer wall integrity as a percentage (0-100).
   */
  public getOuterIntegrity(castleId: string): number {
    const castle = this.castles.get(castleId);
    if (!castle) return 0;
    return castle.outerWallIntegrity;
  }

  /**
   * Get the inner wall integrity as a percentage (0-100).
   */
  public getInnerIntegrity(castleId: string): number {
    const castle = this.castles.get(castleId);
    if (!castle) return 0;
    return castle.innerWallIntegrity;
  }

  /**
   * Get the keep health as a percentage (0-100).
   */
  public getKeepHealth(castleId: string): number {
    const castle = this.castles.get(castleId);
    if (!castle) return 0;
    return castle.keepHealth;
  }

  /**
   * Check if a specific tier has been breached.
   */
  public isBreached(castleId: string, tier: 'outer' | 'inner' | 'keep'): boolean {
    const castle = this.castles.get(castleId);
    if (!castle) return false;

    switch (tier) {
      case 'outer':
        return castle.isOuterBreached;
      case 'inner':
        return castle.isInnerBreached;
      case 'keep':
        return castle.isKeepBreached;
    }
  }

  /**
   * Get all breach information across all tiers for a castle.
   */
  public getAllBreaches(castleId: string): TierBreach[] {
    const castleBreaches = this.tierBreaches.get(castleId);
    if (!castleBreaches) return [];

    return Array.from(castleBreaches.values()).map((tb) => ({
      tier: tb.tier,
      breachPoints: [...tb.breachPoints],
      detectedAt: tb.detectedAt,
    }));
  }

  /**
   * Get a specific castle by ID.
   */
  public getCastle(id: string): MultiTierCastle | undefined {
    return this.castles.get(id);
  }

  /**
   * Get all castles.
   */
  public getAllCastles(): MultiTierCastle[] {
    return Array.from(this.castles.values());
  }

  /**
   * Get recent siege events.
   */
  public getEvents(): SiegeEvent[] {
    return [...this.events];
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

  // ─── Breach Detection ───────────────────────────────────────────────────

  /**
   * Check if a tier has enough adjacent destroyed segments to constitute a breach.
   */
  private checkTierBreach(castleId: string, tierName: 'outer' | 'inner' | 'keep'): boolean {
    const castle = this.castles.get(castleId);
    if (!castle) return false;

    const tier = castle.tiers.find((t) => t.name === tierName);
    if (!tier) return false;

    const destroyedSegments = tier.segments.filter((s) => s.state === 'destroyed');
    if (destroyedSegments.length < this.BREACH_MIN_ADJACENT) return false;

    // Check for clusters of adjacent destroyed segments
    for (const segment of destroyedSegments) {
      const destroyedAdjacent = [segment.id];

      for (const adjId of segment.adjacentIds) {
        const neighbor = tier.segments.find((s) => s.id === adjId);
        if (neighbor && neighbor.state === 'destroyed') {
          destroyedAdjacent.push(adjId);
        }
      }

      if (destroyedAdjacent.length >= this.BREACH_MIN_ADJACENT) {
        // Update castle breach state
        switch (tierName) {
          case 'outer':
            castle.isOuterBreached = true;
            break;
          case 'inner':
            castle.isInnerBreached = true;
            break;
          case 'keep':
            castle.isKeepBreached = true;
            break;
        }

        // Merge breach points
        const castleBreaches = this.tierBreaches.get(castleId);
        if (castleBreaches) {
          const tierBreach = castleBreaches.get(tierName);
          if (tierBreach) {
            // Add any new destroyed segment IDs
            for (const seg of destroyedSegments) {
              if (!tierBreach.breachPoints.some((bp) => bp.destroyedSegmentIds.includes(seg.id))) {
                const breach: BreachPoint = {
                  id: `breach-${castleId}-${tierName}-${seg.id}`,
                  position: seg.position.clone(),
                  destroyedSegmentIds: destroyedAdjacent,
                  createdAt: Date.now(),
                  wallFace: seg.wallFace,
                };
                tierBreach.breachPoints.push(breach);
              }
            }
          }
        }

        return true;
      }
    }

    return false;
  }

  // ─── Integrity Computation ──────────────────────────────────────────────

  /**
   * Compute the integrity percentage for a tier.
   */
  private computeTierIntegrity(tier: WallTier): number {
    if (tier.segments.length === 0) return 100;
    const totalHealth = tier.segments.reduce((sum, s) => sum + s.health, 0);
    const totalMaxHealth = tier.segments.reduce((sum, s) => sum + s.maxHealth, 0);
    return (totalHealth / totalMaxHealth) * 100;
  }

  /**
   * Update all integrity values for a castle after damage.
   */
  private updateCastleIntegrity(castle: MultiTierCastle): void {
    const outerTier = castle.tiers.find((t) => t.name === 'outer');
    const innerTier = castle.tiers.find((t) => t.name === 'inner');
    const keepTier = castle.tiers.find((t) => t.name === 'keep');

    if (outerTier) castle.outerWallIntegrity = this.computeTierIntegrity(outerTier);
    if (innerTier) castle.innerWallIntegrity = this.computeTierIntegrity(innerTier);
    if (keepTier) castle.keepHealth = this.computeTierIntegrity(keepTier);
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
          colors[j * 4 + 3] = Math.max(0, (colors[j * 4 + 3] as number) - fadeRate);
          if (colors[j * 4 + 3] > 0) allFaded = false;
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

    // Animate breach markers (pulse effect)
    const time = Date.now() * 0.001;
    this.breachMarkerGroup.children.forEach((child) => {
      if (child instanceof THREE.Mesh && child.userData.breachId) {
        const material = child.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        if ('emissiveIntensity' in material) {
          material.emissiveIntensity = 0.5 + Math.sin(time * 2) * 0.3;
        }
        if ('opacity' in material && child.geometry.type === 'CylinderGeometry') {
          // Only pulse the beam, not the marker disc
          const cyl = child.geometry as THREE.CylinderGeometry;
          if (cyl.parameters.radiusTop < 0.1) {
            material.opacity = 0.2 + Math.sin(time * 2) * 0.15;
          }
        }
      }
    });
  }

  // ─── Visual Effects ─────────────────────────────────────────────────────

  private updateSegmentVisuals(segment: WallSegmentData, tierName: 'outer' | 'inner' | 'keep'): void {
    const healthRatio = segment.health / segment.maxHealth;
    const material = segment.mesh.material as THREE.MeshStandardMaterial;

    // Determine base/damaged colors based on tier
    let baseColor: THREE.Color;
    let damagedColor: THREE.Color;
    let destroyedColor: THREE.Color;

    switch (tierName) {
      case 'outer':
        baseColor = new THREE.Color(OUTER_WALL_COLORS[0]);
        damagedColor = new THREE.Color(0x5a5a4a);
        destroyedColor = new THREE.Color(0x3a3a2a);
        break;
      case 'inner':
        baseColor = new THREE.Color(INNER_WALL_COLORS[0]);
        damagedColor = new THREE.Color(0x3a3a2e);
        destroyedColor = new THREE.Color(0x252520);
        break;
      case 'keep':
        baseColor = new THREE.Color(KEEP_COLORS[0]);
        damagedColor = new THREE.Color(0x4a3a25);
        destroyedColor = new THREE.Color(0x2a1a10);
        break;
    }

    if (segment.state === 'destroyed') {
      material.color.copy(destroyedColor);
      material.opacity = 0.3;
      material.transparent = true;
    } else if (segment.state === 'crumbling') {
      material.color.copy(baseColor).lerp(damagedColor, 1 - healthRatio);
      material.roughness = 0.85;
    } else {
      // Intact — slight darkening based on damage
      const damageFactor = 1 - healthRatio;
      material.color.copy(baseColor).lerp(damagedColor, damageFactor * 0.5);
      material.roughness = 0.75 + damageFactor * 0.1;
    }

    // Scale y-axis down slightly for damaged segments
    if (segment.state === 'crumbling') {
      const scaleY = 0.7 + healthRatio * 0.3;
      segment.mesh.scale.y = scaleY;
      segment.mesh.position.y =
        segment.position.y - (1 - scaleY) * segment.size.height * 0.5;
    }
  }

  private triggerCrumble(segment: WallSegmentData): void {
    // Spawn heavier debris
    this.spawnDebrisParticles(segment, 'heavy');
    this.spawnDustCloud(segment.position);

    // Visual crumble effect — add random offset and rotation
    segment.mesh.rotation.z = (Math.random() - 0.5) * 0.15;
    segment.mesh.rotation.x = (Math.random() - 0.5) * 0.1;
  }

  private triggerDestruction(segment: WallSegmentData): void {
    // Spawn rubble
    this.spawnRubble(segment);

    // Spawn massive debris
    this.spawnDebrisParticles(segment, 'massive');
    this.spawnDustCloud(segment.position);

    // Hide the segment mesh
    segment.mesh.visible = false;
  }

  private spawnRubble(segment: WallSegmentData): void {
    const rubbleCount = 5 + Math.floor(Math.random() * 4);
    const rubbleGroup = new THREE.Group();
    rubbleGroup.name = `rubble-${segment.id}`;

    for (let i = 0; i < rubbleCount; i++) {
      const size = 0.3 + Math.random() * 0.8;
      const geometry = new THREE.BoxGeometry(size, size * 0.5, size * 0.7);
      const color = RUBBLE_COLORS[Math.floor(Math.random() * RUBBLE_COLORS.length)];
      const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.9,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        segment.position.x + (Math.random() - 0.5) * segment.size.width,
        size * 0.25,
        segment.position.z + (Math.random() - 0.5) * segment.size.depth
      );
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      rubbleGroup.add(mesh);
    }

    this.rubbleGroup.add(rubbleGroup);
    segment.rubbleMesh = rubbleGroup;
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
          position.z + (Math.random() - 0.5) * 2,
        ),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          Math.random() * speed * 0.8,
          (Math.random() - 0.5) * speed,
        ),
        lifetime: 1.5 + Math.random() * 2.5,
        maxLifetime: 1.5 + Math.random() * 2.5,
        size,
        color: new THREE.Color(RUBBLE_COLORS[Math.floor(Math.random() * RUBBLE_COLORS.length)]),
        rotationSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 5,
          (Math.random() - 0.5) * 5,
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

  private spawnBreachMarker(breach: BreachPoint, tierName: 'outer' | 'inner' | 'keep'): void {
    // Color varies by tier
    const markerColor =
      tierName === 'outer' ? 0xff6644 : tierName === 'inner' ? 0xff4422 : 0xff2200;
    const beamColor =
      tierName === 'outer' ? 0xff7755 : tierName === 'inner' ? 0xff5533 : 0xff3311;

    // Glowing marker disc at the breach point
    const markerGeometry = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16);
    const markerMaterial = new THREE.MeshStandardMaterial({
      color: markerColor,
      emissive: markerColor,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.7,
    });
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.position.set(breach.position.x, 0.05, breach.position.z);
    marker.userData.breachId = breach.id;
    marker.userData.tier = tierName;
    this.breachMarkerGroup.add(marker);

    // Vertical beam
    const beamGeometry = new THREE.CylinderGeometry(0.05, 0.05, 15, 8);
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.3,
    });
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.set(breach.position.x, 7.5, breach.position.z);
    beam.userData.breachId = breach.id;
    beam.userData.tier = tierName;
    this.breachMarkerGroup.add(beam);
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private findAdjacentInGroup(segments: WallSegmentData[], position: THREE.Vector3): string[] {
    const adjacent: string[] = [];

    for (const segment of segments) {
      const dist = position.distanceTo(segment.position);
      if (dist <= this.ADJACENCY_RADIUS && dist > 0) {
        adjacent.push(segment.id);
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
    data?: Record<string, unknown>,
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
    this.castleGroup.traverse((obj) => {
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
    this.castles.clear();
    this.tierBreaches.clear();
    this.events = [];
    this.eventListeners = [];
  }
}

// ─── Singleton Instance ────────────────────────────────────────────────────

export const multiTierWallSystem = new MultiTierWallSystem(
  new THREE.Group()
);

export default MultiTierWallSystem;