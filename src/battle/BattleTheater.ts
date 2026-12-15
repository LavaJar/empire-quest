// Battle Theater - Three.js WebGL Rendering Engine
// Manages the 3D battle scene, camera, lighting, and rendering loop

import * as THREE from 'three';
import { BattleScene, CameraView, ParticleEffect, BattleMetrics, BattleWeather, BattleTerrain } from './BattleTypes';
import { MultiTierWallSystem } from './MultiTierWalls';
import { FireDamageSystem } from './FireDamageSystem';
import { SiegeLadderSystem } from './SiegeLadders';
import { ProjectileEffectSystem, getProjectileEffectSystem, resetProjectileEffectSystem } from './ProjectileEffects';
import type { ProjectileType } from './ProjectileEffects';

export class BattleTheater {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock: THREE.Clock;
  private animationId: number = 0;
  private isRunning: boolean = false;

  // Scene groups
  private terrainGroup: THREE.Group;
  private castleGroup: THREE.Group;
  private attackerGroup: THREE.Group;
  private defenderGroup: THREE.Group;
  private siegeGroup: THREE.Group;
  private particleGroup: THREE.Group;
  private bannerGroup: THREE.Group;

  // Lighting
  private sunLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;
  private fireLights: THREE.PointLight[] = [];

  // Camera state
  private currentView: CameraView = { type: 'strategic' };
  private cameraTarget: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private cameraPosition: THREE.Vector3 = new THREE.Vector3(0, 80, 120);
  private cameraTargetPosition: THREE.Vector3 = new THREE.Vector3(0, 80, 120);
  private cameraTargetLookAt: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
  private cameraSpeed: number = 0.03;

  // Weather
  private weatherSystem: WeatherSystem | null = null;

  // Destruction systems
  private multiTierWalls: MultiTierWallSystem | null = null;
  private fireDamage: FireDamageSystem | null = null;
  private siegeLadders: SiegeLadderSystem | null = null;
  private projectileEffects: ProjectileEffectSystem | null = null;

  // Castle tracking
  private currentCastleId: string | null = null;

  // Performance
  private metrics: BattleMetrics = this.createDefaultMetrics();
  private fpsCounter: number = 0;
  private fpsTime: number = 0;
  private currentFPS: number = 60;

  // Quality settings
  private quality: 'low' | 'medium' | 'high' | 'ultra' = 'medium';

  constructor(container: HTMLElement) {
    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.8;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a2e);
    this.scene.fog = new THREE.FogExp2(0x1a1a2e, 0.003);

    // Camera
    this.camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 2000);
    this.camera.position.copy(this.cameraPosition);

    // Clock
    this.clock = new THREE.Clock();

    // Groups
    this.terrainGroup = new THREE.Group();
    this.castleGroup = new THREE.Group();
    this.attackerGroup = new THREE.Group();
    this.defenderGroup = new THREE.Group();
    this.siegeGroup = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.bannerGroup = new THREE.Group();

    this.scene.add(this.terrainGroup);
    this.scene.add(this.castleGroup);
    this.scene.add(this.attackerGroup);
    this.scene.add(this.defenderGroup);
    this.scene.add(this.siegeGroup);
    this.scene.add(this.particleGroup);
    this.scene.add(this.bannerGroup);

    // Lighting
    this.setupLighting();

    // Handle resize
    window.addEventListener('resize', () => this.onResize(container));
  }

  private setupLighting() {
    // Ambient light
    this.ambientLight = new THREE.AmbientLight(0x404060, 0.4);
    this.scene.add(this.ambientLight);

    // Hemisphere light for sky/ground color
    const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x362907, 0.3);
    this.scene.add(hemiLight);

    // Sun light
    this.sunLight = new THREE.DirectionalLight(0xffeedd, 1.2);
    this.sunLight.position.set(100, 150, 80);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 500;
    this.sunLight.shadow.camera.left = -100;
    this.sunLight.shadow.camera.right = 100;
    this.sunLight.shadow.camera.top = 100;
    this.sunLight.shadow.camera.bottom = -100;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);
  }

  private createDefaultMetrics(): BattleMetrics {
    return {
      attackerStrength: 0,
      defenderStrength: 0,
      visibleRepresentatives: 0,
      attackerMorale: 70,
      defenderMorale: 70,
      attackerFatigue: 0,
      defenderFatigue: 0,
      attackerFood: 100,
      defenderFood: 100,
      attackerAmmo: 100,
      defenderAmmo: 100,
      wallIntegrity: 100,
      gateIntegrity: 100,
      attackerCasualties: 0,
      defenderCasualties: 0,
      phase: 'assembling',
      weather: { type: 'clear', intensity: 0, windDirection: 0, windSpeed: 0 },
      timeOfDay: 10,
      reinforcements: { attacker: 0, defender: 0 },
    };
  }

  public async loadScene(scene: BattleScene) {
    this.clearScene();
    await this.buildTerrain(scene.terrain, scene.weather, scene.season);
    await this.buildCastle(scene.castle);
    await this.buildArmies(scene);
    this.setupWeather(scene.weather);
    this.updateTimeOfDay(scene.timeOfDay);
    this.metrics = { ...this.createDefaultMetrics(), ...this.calculateMetrics(scene) };
  }

  private async buildTerrain(terrain: BattleTerrain, weather: BattleWeather, season: string) {
    // Ground plane
    const groundGeometry = new THREE.PlaneGeometry(400, 400, 128, 128);
    const positions = groundGeometry.attributes.position;

    // Add terrain variation
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getY(i);
      const elevation = terrain.elevation(x, z);
      positions.setZ(i, elevation);
    }
    groundGeometry.computeVertexNormals();

    // Ground material based on season/weather
    let groundColor = 0x3d5c3a; // summer green
    if (season === 'winter') groundColor = 0xd4d4d4;
    else if (season === 'autumn') groundColor = 0x8b6914;
    else if (season === 'spring') groundColor = 0x4a7c3f;
    if (weather.type === 'rain') groundColor = new THREE.Color(groundColor).multiplyScalar(0.8).getHex();

    const groundMaterial = new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: 0.9,
      metalness: 0.1,
    });

    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.terrainGroup.add(ground);

    // Add some terrain features
    this.addTerrainFeatures(terrain, season);
  }

  private addTerrainFeatures(terrain: BattleTerrain, season: string) {
    // Add scattered rocks
    const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.8 });

    for (let i = 0; i < 30; i++) {
      const rock = new THREE.Mesh(rockGeometry, rockMaterial);
      rock.position.set(
        (Math.random() - 0.5) * 200,
        0.5,
        (Math.random() - 0.5) * 200
      );
      rock.scale.setScalar(0.5 + Math.random() * 1.5);
      rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.terrainGroup.add(rock);
    }

    // Add grass tufts (simple planes)
    const grassGeometry = new THREE.PlaneGeometry(0.3, 0.8);
    const grassMaterial = new THREE.MeshStandardMaterial({
      color: season === 'winter' ? 0x888888 : 0x4a7c3f,
      side: THREE.DoubleSide,
      transparent: true,
    });

    for (let i = 0; i < 200; i++) {
      const grass = new THREE.Mesh(grassGeometry, grassMaterial);
      grass.position.set(
        (Math.random() - 0.5) * 150,
        0.4,
        (Math.random() - 0.5) * 150
      );
      grass.rotation.y = Math.random() * Math.PI;
      this.terrainGroup.add(grass);
    }
  }

  private async buildCastle(castleSections: any[]) {
    // Initialize destruction systems with castleGroup as parent
    this.initDestructionSystems();

    // Build multi-tier castle using destruction system
    if (this.multiTierWalls) {
      const castle = this.multiTierWalls.createCastle('Northwell', {
        position: new THREE.Vector3(0, 0, 0),
        outerWallHealth: 80,
        innerWallHealth: 100,
        keepHealth: 120,
      });
      this.currentCastleId = castle.id;

      // Register castle segments with fire system
      if (this.fireDamage) {
        castle.tiers.forEach(tier => {
          tier.segments.forEach(seg => {
            this.fireDamage!.registerStructure(seg.id, seg.health);
          });
        });
      }
    }

    // Add battlements on top of the multi-tier walls
    this.addBattlements();

    // Courtyard
    const courtyardGeometry = new THREE.PlaneGeometry(60, 60);
    const courtyardMaterial = new THREE.MeshStandardMaterial({
      color: 0x7a7570,
      roughness: 0.9,
    });
    const courtyard = new THREE.Mesh(courtyardGeometry, courtyardMaterial);
    courtyard.rotation.x = -Math.PI / 2;
    courtyard.position.set(0, 0.1, 0);
    courtyard.receiveShadow = true;
    this.castleGroup.add(courtyard);
  }

  private initDestructionSystems() {
    // Reset any previous projectile system
    resetProjectileEffectSystem();

    // Multi-tier wall system — replaces primitive castle
    this.multiTierWalls = new MultiTierWallSystem(this.castleGroup);

    // Fire damage system — fire zones, smoke, flame particles
    this.fireDamage = new FireDamageSystem(this.particleGroup);

    // Siege ladder system — wooden ladders against walls
    this.siegeLadders = new SiegeLadderSystem(this.siegeGroup);

    // Projectile effect system — trebuchet stones, arrows, flaming projectiles
    this.projectileEffects = getProjectileEffectSystem(this.particleGroup);
  }

  private addBattlements() {
    const battlementGeometry = new THREE.BoxGeometry(1.5, 2, 1);
    const battlementMaterial = new THREE.MeshStandardMaterial({
      color: 0x8b8680,
      roughness: 0.7,
    });

    // Add battlements along walls
    for (let x = -38; x <= 38; x += 3) {
      const b = new THREE.Mesh(battlementGeometry, battlementMaterial);
      b.position.set(x, 13, -40);
      b.castShadow = true;
      this.castleGroup.add(b);

      const b2 = b.clone();
      b2.position.z = 40;
      this.castleGroup.add(b2);
    }

    for (let z = -38; z <= 38; z += 3) {
      const b = new THREE.Mesh(battlementGeometry, battlementMaterial);
      b.position.set(-40, 13, z);
      b.castShadow = true;
      this.castleGroup.add(b);

      const b2 = b.clone();
      b2.position.x = 40;
      this.castleGroup.add(b2);
    }
  }

  private async buildArmies(scene: BattleScene) {
    // Build attacker army
    scene.attackers.forEach(unit => {
      this.createUnitGroup(unit, this.attackerGroup, 0xcc4444); // Red for attackers
    });

    // Build defender army
    scene.defenders.forEach(unit => {
      this.createUnitGroup(unit, this.defenderGroup, 0x4444cc); // Blue for defenders
    });

    // Build siege engines
    scene.siegeEngines.forEach(engine => {
      this.createSiegeEngine(engine);
    });
  }

  private createUnitGroup(unit: any, group: THREE.Group, factionColor: number) {
    const unitGroup = new THREE.Group();

    // Create instanced meshes for this unit type
    const count = Math.min(unit.visibleCount, 50); // Limit visible units

    switch (unit.type) {
      case 'infantry':
        this.createInfantryUnit(unitGroup, count, factionColor);
        break;
      case 'archer':
        this.createArcherUnit(unitGroup, count, factionColor);
        break;
      case 'cavalry':
        this.createCavalryUnit(unitGroup, count, factionColor);
        break;
      case 'engineer':
        this.createEngineerUnit(unitGroup, count, factionColor);
        break;
      case 'general':
        this.createGeneralUnit(unitGroup, factionColor);
        break;
    }

    unitGroup.position.set(unit.x, 0, unit.z);
    group.add(unitGroup);
  }

  private createInfantryUnit(group: THREE.Group, count: number, factionColor: number) {
    const bodyGeometry = new THREE.CylinderGeometry(0.3, 0.3, 1.2, 6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: factionColor });
    const headGeometry = new THREE.SphereGeometry(0.25, 6, 6);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xd4a574 }); // Skin tone

    for (let i = 0; i < count; i++) {
      const soldier = new THREE.Group();

      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.position.y = 0.6;
      body.castShadow = true;
      soldier.add(body);

      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.y = 1.4;
      head.castShadow = true;
      soldier.add(head);

      // Weapon
      const weaponGeometry = new THREE.BoxGeometry(0.1, 1.5, 0.1);
      const weaponMaterial = new THREE.MeshStandardMaterial({ color: 0x888888 });
      const weapon = new THREE.Mesh(weaponGeometry, weaponMaterial);
      weapon.position.set(0.4, 0.8, 0);
      soldier.add(weapon);

      // Position in formation
      const row = Math.floor(i / 10);
      const col = i % 10;
      soldier.position.set(col * 0.8 - 4, 0, row * 1.2);

      group.add(soldier);
    }
  }

  private createArcherUnit(group: THREE.Group, count: number, factionColor: number) {
    const bodyGeometry = new THREE.CylinderGeometry(0.3, 0.3, 1.2, 6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: factionColor });
    const headGeometry = new THREE.SphereGeometry(0.25, 6, 6);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xd4a574 });

    for (let i = 0; i < count; i++) {
      const archer = new THREE.Group();

      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.position.y = 0.6;
      body.castShadow = true;
      archer.add(body);

      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.y = 1.4;
      head.castShadow = true;
      archer.add(head);

      // Bow
      const bowGeometry = new THREE.TorusGeometry(0.4, 0.05, 4, 8, Math.PI);
      const bowMaterial = new THREE.MeshStandardMaterial({ color: 0x8b4513 });
      const bow = new THREE.Mesh(bowGeometry, bowMaterial);
      bow.position.set(0.5, 0.8, 0);
      bow.rotation.z = Math.PI / 2;
      archer.add(bow);

      const row = Math.floor(i / 8);
      const col = i % 8;
      archer.position.set(col * 1.0 - 3.5, 0, row * 1.5);

      group.add(archer);
    }
  }

  private createCavalryUnit(group: THREE.Group, count: number, factionColor: number) {
    for (let i = 0; i < count; i++) {
      const cavalry = new THREE.Group();

      // Horse body
      const horseBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.8, 1.6),
        new THREE.MeshStandardMaterial({ color: 0x8b4513 })
      );
      horseBody.position.y = 1.0;
      horseBody.castShadow = true;
      cavalry.add(horseBody);

      // Horse head
      const horseHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.4, 0.6),
        new THREE.MeshStandardMaterial({ color: 0x8b4513 })
      );
      horseHead.position.set(0, 1.6, 0.8);
      horseHead.castShadow = true;
      cavalry.add(horseHead);

      // Rider
      const riderBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 1.0, 6),
        new THREE.MeshStandardMaterial({ color: factionColor })
      );
      riderBody.position.y = 1.9;
      riderBody.castShadow = true;
      cavalry.add(riderBody);

      const riderHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xd4a574 })
      );
      riderHead.position.y = 2.5;
      riderHead.castShadow = true;
      cavalry.add(riderHead);

      // Lance
      const lance = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 3, 4),
        new THREE.MeshStandardMaterial({ color: 0x888888 })
      );
      lance.position.set(0.5, 2, 0);
      lance.rotation.z = Math.PI / 6;
      cavalry.add(lance);

      const row = Math.floor(i / 5);
      const col = i % 5;
      cavalry.position.set(col * 1.5 - 3, 0, row * 2);

      group.add(cavalry);
    }
  }

  private createEngineerUnit(group: THREE.Group, count: number, factionColor: number) {
    const bodyGeometry = new THREE.CylinderGeometry(0.3, 0.3, 1.2, 6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x8b7355 }); // Brown for engineers
    const headGeometry = new THREE.SphereGeometry(0.25, 6, 6);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xd4a574 });

    for (let i = 0; i < count; i++) {
      const engineer = new THREE.Group();

      const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
      body.position.y = 0.6;
      body.castShadow = true;
      engineer.add(body);

      const head = new THREE.Mesh(headGeometry, headMaterial);
      head.position.y = 1.4;
      head.castShadow = true;
      engineer.add(head);

      const row = Math.floor(i / 4);
      const col = i % 4;
      engineer.position.set(col * 1.2 - 1.5, 0, row * 1.5);

      group.add(engineer);
    }
  }

  private createGeneralUnit(group: THREE.Group, factionColor: number) {
    const general = new THREE.Group();

    // Body
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 1.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xffd700 }) // Gold for general
    );
    body.position.y = 0.7;
    body.castShadow = true;
    general.add(body);

    // Head
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xd4a574 })
    );
    head.position.y = 1.6;
    head.castShadow = true;
    general.add(head);

    // Helmet
    const helmet = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 0.5, 6),
      new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.8 })
    );
    helmet.position.y = 2.0;
    helmet.castShadow = true;
    general.add(helmet);

    group.add(general);
  }

  private createSiegeEngine(engine: any) {
    const siegeGroup = new THREE.Group();

    // Simple catapult/trebuchet
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(2, 1, 2),
      new THREE.MeshStandardMaterial({ color: 0x8b4513 })
    );
    base.position.y = 0.5;
    base.castShadow = true;
    siegeGroup.add(base);

    // Arm
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 4, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x654321 })
    );
    arm.position.y = 3;
    arm.castShadow = true;
    siegeGroup.add(arm);

    // Counterweight
    const counterweight = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x666666 })
    );
    counterweight.position.set(0, 1.5, -1.5);
    counterweight.castShadow = true;
    siegeGroup.add(counterweight);

    siegeGroup.position.set(engine.x, 0, engine.z);
    this.siegeGroup.add(siegeGroup);
  }

  private setupWeather(weather: BattleWeather) {
    if (this.weatherSystem) {
      this.particleGroup.remove(this.weatherSystem.mesh);
    }

    if (weather.type === 'rain') {
      this.weatherSystem = new WeatherSystem('rain', weather.intensity);
    } else if (weather.type === 'snow') {
      this.weatherSystem = new WeatherSystem('snow', weather.intensity);
    } else if (weather.type === 'fog') {
      this.scene.fog = new THREE.FogExp2(0x888888, 0.01);
    }

    if (this.weatherSystem) {
      this.particleGroup.add(this.weatherSystem.mesh);
    }
  }

  private updateTimeOfDay(hour: number) {
    // Adjust lighting based on time of day
    const sunAngle = (hour / 24) * Math.PI * 2;
    this.sunLight.position.set(
      Math.cos(sunAngle) * 100,
      Math.sin(sunAngle) * 100,
      80
    );

    // Adjust sky color and ambient light
    const dayFactor = Math.max(0, Math.sin(sunAngle));
    this.ambientLight.intensity = 0.2 + dayFactor * 0.4;
    this.sunLight.intensity = dayFactor * 1.5;

    // Sky color
    const skyColor = new THREE.Color().lerpColors(
      new THREE.Color(0x0a0a1a), // Night
      new THREE.Color(0x87ceeb), // Day
      dayFactor
    );
    this.scene.background = skyColor;
    if (this.scene.fog) {
      this.scene.fog.color = skyColor;
    }
  }

  public setCameraView(view: CameraView) {
    this.currentView = view;

    switch (view.type) {
      case 'strategic':
        this.cameraTargetPosition.set(0, 100, 150);
        this.cameraTargetLookAt.set(0, 0, 0);
        break;
      case 'tactical':
        this.cameraTargetPosition.set(50, 40, 80);
        this.cameraTargetLookAt.set(0, 5, 0);
        break;
      case 'formation':
        this.cameraTargetPosition.set(20, 20, 40);
        this.cameraTargetLookAt.set(0, 2, 0);
        break;
      case 'siege':
        this.cameraTargetPosition.set(-30, 30, 60);
        this.cameraTargetLookAt.set(0, 10, 40);
        break;
      case 'wall':
        this.cameraTargetPosition.set(0, 25, 60);
        this.cameraTargetLookAt.set(0, 10, 40);
        break;
      case 'breach':
        this.cameraTargetPosition.set(10, 15, 50);
        this.cameraTargetLookAt.set(0, 5, 40);
        break;
      case 'victory':
        this.cameraTargetPosition.set(0, 80, 100);
        this.cameraTargetLookAt.set(0, 10, 0);
        break;
      case 'free':
        // Manual camera control
        break;
    }
  }

  public start() {
    this.isRunning = true;
    this.animate();
  }

  public stop() {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
  }

  private animate = () => {
    if (!this.isRunning) return;

    this.animationId = requestAnimationFrame(this.animate);

    const delta = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // Update FPS
    this.fpsCounter++;
    this.fpsTime += delta;
    if (this.fpsTime >= 1) {
      this.currentFPS = this.fpsCounter;
      this.fpsCounter = 0;
      this.fpsTime = 0;
    }

    // Smooth camera movement
    this.cameraPosition.lerp(this.cameraTargetPosition, this.cameraSpeed);
    this.cameraTarget.lerp(this.cameraTargetLookAt, this.cameraSpeed);
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraTarget);

    // Animate units
    this.animateUnits(elapsed);

    // Update weather
    if (this.weatherSystem) {
      this.weatherSystem.update(delta);
    }

    // Update destruction systems
    if (this.multiTierWalls) {
      this.multiTierWalls.update(delta);
    }
    if (this.fireDamage) {
      this.fireDamage.update(delta);
    }
    if (this.siegeLadders) {
      this.siegeLadders.update(delta);
    }
    if (this.projectileEffects) {
      this.projectileEffects.update(delta);
    }

    // Update particles
    this.updateParticles(delta);

    // Render
    this.renderer.render(this.scene, this.camera);
  }

  private animateUnits(elapsed: number) {
    // Simple idle animation for units
    const animateGroup = (group: THREE.Group) => {
      group.children.forEach((unit: THREE.Object3D, index: number) => {
        if (unit instanceof THREE.Group) {
          // Subtle breathing animation
          unit.children.forEach((part: THREE.Object3D, partIndex: number) => {
            if (part instanceof THREE.Mesh && part.position.y > 0) {
              part.position.y += Math.sin(elapsed * 2 + index + partIndex) * 0.001;
            }
          });
        }
      });
    };

    animateGroup(this.attackerGroup);
    animateGroup(this.defenderGroup);
  }

  private updateParticles(delta: number) {
    // Update particle effects
    this.particleGroup.children.forEach((particle: THREE.Object3D) => {
      if (particle.userData.update) {
        particle.userData.update(delta);
      }
    });
  }

  private calculateMetrics(scene: BattleScene): Partial<BattleMetrics> {
    const attackerStrength = scene.attackers.reduce((sum, u) => sum + u.count, 0);
    const defenderStrength = scene.defenders.reduce((sum, u) => sum + u.count, 0);
    const visibleRepresentatives = scene.attackers.reduce((sum, u) => sum + u.visibleCount, 0) +
                                   scene.defenders.reduce((sum, u) => sum + u.visibleCount, 0);

    return {
      attackerStrength,
      defenderStrength,
      visibleRepresentatives,
      attackerMorale: scene.attackers.reduce((sum, u) => sum + u.morale, 0) / scene.attackers.length,
      defenderMorale: scene.defenders.reduce((sum, u) => sum + u.morale, 0) / scene.defenders.length,
      attackerFatigue: scene.attackers.reduce((sum, u) => sum + u.fatigue, 0) / scene.attackers.length,
      defenderFatigue: scene.defenders.reduce((sum, u) => sum + u.fatigue, 0) / scene.defenders.length,
      wallIntegrity: scene.castle.reduce((sum, c) => sum + c.health, 0) / scene.castle.length,
      gateIntegrity: scene.castle.find(c => c.type === 'gate')?.health || 100,
    };
  }

  public getMetrics(): BattleMetrics {
    return this.metrics;
  }

  public getFPS(): number {
    return this.currentFPS;
  }

  public getScene(): THREE.Scene {
    return this.scene;
  }

  public getRenderer(): THREE.WebGLRenderer {
    return this.renderer;
  }

  // ─── Siege Action Methods ──────────────────────────────────────────────

  /**
   * Fire a trebuchet at the castle wall.
   * Creates a visible projectile and damages the target tier.
   */
  public fireTrebuchet(targetTier: 'outer' | 'inner' | 'keep' = 'outer', flaming: boolean = false): void {
    if (!this.currentCastleId || !this.multiTierWalls || !this.projectileEffects) return;

    const castle = this.multiTierWalls.getCastle(this.currentCastleId);
    if (!castle) return;

    const tier = castle.tiers.find(t => t.name === targetTier);
    if (!tier) return;

    // Find a target segment on the south face (attacker side)
    const targetSegment = tier.segments.find(s => s.wallFace === 'south' && s.state !== 'destroyed');
    if (!targetSegment) return;

    // Launch position: attacker siege area
    const launchPos = new THREE.Vector3(
      (Math.random() - 0.5) * 20,
      2,
      80 + Math.random() * 20
    );

    // Fire projectile
    const type: ProjectileType = flaming ? 'flaming_stone' : 'stone';
    this.projectileEffects.fireProjectile(
      type,
      launchPos,
      targetSegment.position.clone(),
      20
    );

    // Apply damage to tier (will be processed when projectile lands)
    setTimeout(() => {
      if (this.multiTierWalls && this.currentCastleId) {
        const damage = 5 + Math.random() * 10;
        const events = this.multiTierWalls.damageTier(this.currentCastleId!, targetTier, damage);

        // If flaming, also ignite fire at impact
        if (flaming && this.fireDamage) {
          this.fireDamage.ignite(
            targetSegment.position.clone(),
            'trebuchet',
            [targetSegment.id]
          );
        }

        // Emit events to UI
        events.forEach(evt => {
          if (this.onSiegeEvent) this.onSiegeEvent(evt);
        });
      }
    }, 3500); // Delay damage to match projectile flight time
  }

  /**
   * Place a siege ladder against the castle wall.
   */
  public placeLadder(targetTier: 'outer' | 'inner' | 'keep' = 'outer'): string | null {
    if (!this.currentCastleId || !this.multiTierWalls || !this.siegeLadders) return null;

    const castle = this.multiTierWalls.getCastle(this.currentCastleId);
    if (!castle) return null;

    const tier = castle.tiers.find(t => t.name === targetTier);
    if (!tier) return null;

    // Find a target segment on the south face
    const targetSegment = tier.segments.find(s => s.wallFace === 'south' && s.state !== 'destroyed');
    if (!targetSegment) return null;

    return this.siegeLadders.placeLadder(
      targetSegment.id,
      targetSegment.position.clone(),
      targetSegment.wallFace
    );
  }

  /**
   * Ignite a fire at a position on the battlefield.
   */
  public igniteFire(position: THREE.Vector3, source: 'arrow' | 'trebuchet' | 'oil' = 'trebuchet'): string {
    if (!this.fireDamage) return '';
    return this.fireDamage.ignite(position, source);
  }

  /**
   * Get current wall integrity for UI display.
   */
  public getWallIntegrity(): { outer: number; inner: number; keep: number } {
    if (!this.currentCastleId || !this.multiTierWalls) {
      return { outer: 100, inner: 100, keep: 100 };
    }

    const castle = this.multiTierWalls.getCastle(this.currentCastleId);
    if (!castle) {
      return { outer: 100, inner: 100, keep: 100 };
    }

    return {
      outer: castle.outerWallIntegrity,
      inner: castle.innerWallIntegrity,
      keep: castle.keepHealth,
    };
  }

  /**
   * Get active fire count for UI display.
   */
  public getActiveFireCount(): number {
    return this.fireDamage?.getActiveFireCount() ?? 0;
  }

  /**
   * Get active ladder count for UI display.
   */
  public getActiveLadderCount(): number {
    return this.siegeLadders?.getActiveLadderCount() ?? 0;
  }

  // Siege event callback
  public onSiegeEvent?: (event: { type: string; message: string; severity: string }) => void;

  public clearScene() {
    // Dispose destruction systems first
    if (this.multiTierWalls) {
      this.multiTierWalls.dispose();
      this.multiTierWalls = null;
    }
    if (this.fireDamage) {
      this.fireDamage.dispose();
      this.fireDamage = null;
    }
    if (this.siegeLadders) {
      this.siegeLadders.dispose();
      this.siegeLadders = null;
    }
    if (this.projectileEffects) {
      this.projectileEffects.dispose();
      this.projectileEffects = null;
    }
    resetProjectileEffectSystem();
    this.currentCastleId = null;

    this.terrainGroup.clear();
    this.castleGroup.clear();
    this.attackerGroup.clear();
    this.defenderGroup.clear();
    this.siegeGroup.clear();
    this.particleGroup.clear();
    this.bannerGroup.clear();
  }

  private onResize(container: HTMLElement) {
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }

  public dispose() {
    this.stop();

    // Dispose destruction systems
    if (this.multiTierWalls) {
      this.multiTierWalls.dispose();
      this.multiTierWalls = null;
    }
    if (this.fireDamage) {
      this.fireDamage.dispose();
      this.fireDamage = null;
    }
    if (this.siegeLadders) {
      this.siegeLadders.dispose();
      this.siegeLadders = null;
    }
    if (this.projectileEffects) {
      this.projectileEffects.dispose();
      this.projectileEffects = null;
    }
    resetProjectileEffectSystem();

    this.renderer.dispose();
    this.scene.traverse((object: THREE.Object3D) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) {
          object.material.forEach((m: THREE.Material) => m.dispose());
        } else {
          object.material.dispose();
        }
      }
    });
  }
}

// Weather System
class WeatherSystem {
  mesh: THREE.Points;
  private type: 'rain' | 'snow';
  private intensity: number;
  private particles: THREE.BufferGeometry;
  private velocities: Float32Array;

  constructor(type: 'rain' | 'snow', intensity: number) {
    this.type = type;
    this.intensity = intensity;

    const count = type === 'rain' ? 5000 : 3000;
    this.particles = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 200;
      positions[i * 3 + 1] = Math.random() * 100;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 200;
      this.velocities[i] = type === 'rain' ? 0.5 + Math.random() * 0.5 : 0.1 + Math.random() * 0.1;
    }

    this.particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: type === 'rain' ? 0x8888ff : 0xffffff,
      size: type === 'rain' ? 0.3 : 0.5,
      transparent: true,
      opacity: intensity * 0.6,
    });

    this.mesh = new THREE.Points(this.particles, material);
  }

  update(delta: number) {
    const positions = this.particles.attributes.position.array as Float32Array;

    for (let i = 0; i < positions.length / 3; i++) {
      positions[i * 3 + 1] -= this.velocities[i] * delta * 60;

      // Reset particles that fall below ground
      if (positions[i * 3 + 1] < 0) {
        positions[i * 3] = (Math.random() - 0.5) * 200;
        positions[i * 3 + 1] = 100;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 200;
      }
    }

    this.particles.attributes.position.needsUpdate = true;
  }
}

export default BattleTheater;