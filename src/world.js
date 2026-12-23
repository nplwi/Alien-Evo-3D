import * as THREE from 'three';

const PALETTE = {
  atmosphere: 0x3d2b22,
  skyLight: 0xe6a87c,
  groundBounce: 0x263022,
  sunLight: 0xffcf99,
  ochre: new THREE.Color(0x6e4e37),
  moss: new THREE.Color(0x3a4930),
  terracotta: new THREE.Color(0x845239),
  rockDark: 0x473c35,
  rockWarm: 0x5f4b3c,
  stalk: 0x35422c,
  capBase: 0x8b6b35,
  capGlow: 0x7c8a32,
  spire: 0x6a4332,
  spore: 0x8ea83e,
  sporeGlow: 0x6f8f22,
  chitinShell: 0x9c6533,
  chitinDark: 0x2f231a,
  chitinEye: 0xd99b43,
  predatorBody: 0x9e3e29,
  predatorCrest: 0xc9a578,
  predatorEye: 0xe86a38,
};

const ARENA_SPAWN_RADIUS = 58;

/**
 * Deterministic seeded PRNG (Mulberry32) for reproducible world generation.
 * @param {number} seed
 * @returns {() => number}
 */
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes terrain elevation at world coordinates (x, z).
 * Keeps the central arena mostly flat while gently rolling toward the rim.
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
export function getTerrainHeight(x, z) {
  const dist = Math.hypot(x, z);
  const arenaMask = THREE.MathUtils.smoothstep(dist, 14, 58);
  const gentleWave =
    Math.sin(x * 0.065) * Math.cos(z * 0.065) * 1.8 +
    Math.sin(x * 0.14 + z * 0.11) * 0.55;
  const microContour = Math.sin(x * 0.25) * Math.cos(z * 0.22) * 0.12;
  const outerRim = Math.pow(THREE.MathUtils.clamp((dist - 72) / 48, 0, 1), 2) * 11;

  return microContour + gentleWave * arenaMask + outerRim;
}

/**
 * Builds the contoured low-poly terrain with organic vertex color blending.
 * @param {() => number} rng
 * @returns {THREE.Mesh}
 */
function createTerrain(rng) {
  const size = 240;
  const segments = 76;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = getTerrainHeight(x, z);
    positions.setY(i, y);

    const mossBlend = THREE.MathUtils.clamp(
      0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.04) + (rng() - 0.5) * 0.12,
      0,
      1
    );
    const heightBlend = THREE.MathUtils.clamp((y - 0.8) / 5.5, 0, 1);

    color.copy(PALETTE.ochre).lerp(PALETTE.moss, mossBlend * 0.65);
    color.lerp(PALETTE.terracotta, heightBlend * 0.7);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  return terrain;
}

/**
 * Creates a low-poly alien rock cluster.
 * @param {() => number} rng
 * @param {THREE.Material[]} materials
 * @returns {THREE.Group}
 */
function createRockCluster(rng, materials) {
  const group = new THREE.Group();
  const count = 1 + Math.floor(rng() * 3);

  for (let i = 0; i < count; i++) {
    const radius = 0.65 + rng() * 1.4;
    const geo =
      rng() > 0.45
        ? new THREE.DodecahedronGeometry(radius, 0)
        : new THREE.IcosahedronGeometry(radius, 0);
    const mat = materials[Math.floor(rng() * materials.length)];
    const rock = new THREE.Mesh(geo, mat);

    rock.scale.set(
      0.8 + rng() * 0.7,
      0.55 + rng() * 0.85,
      0.8 + rng() * 0.7
    );
    rock.position.set(
      (rng() - 0.5) * 1.8,
      radius * rock.scale.y * 0.4,
      (rng() - 0.5) * 1.8
    );
    rock.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  return group;
}

/**
 * Creates a biopunk spore pod / alien fungus with subtle organic glow.
 * @param {() => number} rng
 * @param {THREE.Material} stalkMat
 * @param {THREE.Material} capMat
 * @returns {THREE.Group}
 */
function createSporeFlora(rng, stalkMat, capMat) {
  const group = new THREE.Group();
  const height = 1.4 + rng() * 2.1;
  const stalkGeo = new THREE.CylinderGeometry(0.12, 0.28, height, 6);
  const stalk = new THREE.Mesh(stalkGeo, stalkMat);
  stalk.position.y = height * 0.5;
  stalk.rotation.z = (rng() - 0.5) * 0.18;
  stalk.castShadow = true;
  stalk.receiveShadow = true;
  group.add(stalk);

  const capRadius = 0.6 + rng() * 0.75;
  const capGeo = new THREE.ConeGeometry(capRadius, capRadius * 0.75, 7);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.set(
    -Math.sin(stalk.rotation.z) * height * 0.45,
    height,
    0
  );
  cap.rotation.z = stalk.rotation.z * 1.1;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  return group;
}

/**
 * Creates a cluster of organic coral-like alien spires.
 * @param {() => number} rng
 * @param {THREE.Material} spireMat
 * @returns {THREE.Group}
 */
function createTendrilSpire(rng, spireMat) {
  const group = new THREE.Group();
  const count = 2 + Math.floor(rng() * 3);

  for (let i = 0; i < count; i++) {
    const height = 1.2 + rng() * 2.4;
    const radius = 0.18 + rng() * 0.24;
    const geo = new THREE.ConeGeometry(radius, height, 5);
    const spire = new THREE.Mesh(geo, spireMat);
    spire.position.set(
      (rng() - 0.5) * 0.7,
      height * 0.45,
      (rng() - 0.5) * 0.7
    );
    spire.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
    spire.castShadow = true;
    spire.receiveShadow = true;
    group.add(spire);
  }

  return group;
}

/**
 * Builds the Alien Evo 3D planetary arena, lighting, fog, and props.
 * @param {THREE.Scene} scene
 * @returns {{ update: (elapsed: number, delta: number) => void }}
 */
export function createWorld(scene) {
  const rng = createRng(42077);

  // Warm dusk / muted ochre-moss atmosphere
  scene.background = new THREE.Color(PALETTE.atmosphere);
  scene.fog = new THREE.FogExp2(PALETTE.atmosphere, 0.0115);

  // Hemisphere + Directional lighting with shadow map
  const hemiLight = new THREE.HemisphereLight(
    PALETTE.skyLight,
    PALETTE.groundBounce,
    0.85
  );
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(PALETTE.sunLight, 1.8);
  dirLight.position.set(42, 56, 32);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 160;
  dirLight.shadow.camera.left = -65;
  dirLight.shadow.camera.right = 65;
  dirLight.shadow.camera.top = 65;
  dirLight.shadow.camera.bottom = -65;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);

  // Terrain
  const terrain = createTerrain(rng);
  scene.add(terrain);

  // Shared materials for low-poly rocks & biopunk flora
  const rockMaterials = [
    new THREE.MeshStandardMaterial({
      color: PALETTE.rockDark,
      roughness: 0.9,
      flatShading: true,
    }),
    new THREE.MeshStandardMaterial({
      color: PALETTE.rockWarm,
      roughness: 0.88,
      flatShading: true,
    }),
  ];

  const stalkMat = new THREE.MeshStandardMaterial({
    color: PALETTE.stalk,
    roughness: 0.85,
    flatShading: true,
  });

  const capMat = new THREE.MeshStandardMaterial({
    color: PALETTE.capBase,
    emissive: PALETTE.capGlow,
    emissiveIntensity: 0.35,
    roughness: 0.65,
    flatShading: true,
  });

  const spireMat = new THREE.MeshStandardMaterial({
    color: PALETTE.spire,
    roughness: 0.8,
    flatShading: true,
  });

  // Scatter rocks and flora outside a clean central spawn clearing
  const swayProps = [];

  for (let i = 0; i < 42; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 11 + rng() * 68;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = getTerrainHeight(x, z);

    const cluster = createRockCluster(rng, rockMaterials);
    cluster.position.set(x, y - 0.15, z);
    cluster.rotation.y = rng() * Math.PI * 2;
    scene.add(cluster);
  }

  for (let i = 0; i < 36; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 9 + rng() * 62;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = getTerrainHeight(x, z);

    const isSpore = rng() > 0.4;
    const flora = isSpore
      ? createSporeFlora(rng, stalkMat, capMat)
      : createTendrilSpire(rng, spireMat);

    flora.position.set(x, y - 0.08, z);
    flora.rotation.y = rng() * Math.PI * 2;
    scene.add(flora);

    swayProps.push({
      mesh: flora,
      phase: rng() * Math.PI * 2,
      speed: 0.8 + rng() * 0.7,
      baseRotZ: flora.rotation.z,
    });
  }

  // Ecosystem: 3 DNA sources (Biomass Spores, Chitin Mites, Fast Predators)
  const ecosystem = createEcosystem(scene, rng);

  return {
    update(elapsed, delta, playerContext) {
      for (let i = 0; i < swayProps.length; i++) {
        const item = swayProps[i];
        item.mesh.rotation.z =
          item.baseRotZ + Math.sin(elapsed * item.speed + item.phase) * 0.025;
      }
      ecosystem.update(elapsed, delta, playerContext);
    },
    triggerPlasmaBeam: ecosystem.triggerPlasmaBeam,
    summonBrood: ecosystem.summonBrood,
  };
}

/**
 * Picks a random spawn point on the arena away from the player.
 * @param {() => number} rng
 * @param {THREE.Vector3 | null} avoidPos
 * @param {number} minDistFromAvoid
 * @returns {{ x: number, z: number }}
 */
function pickSpawnPoint(rng, avoidPos = null, minDistFromAvoid = 12) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = 8 + rng() * (ARENA_SPAWN_RADIUS - 8);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (!avoidPos || Math.hypot(x - avoidPos.x, z - avoidPos.z) >= minDistFromAvoid) {
      return { x, z };
    }
  }
  const fallbackAngle = rng() * Math.PI * 2;
  return {
    x: Math.cos(fallbackAngle) * 32,
    z: Math.sin(fallbackAngle) * 32,
  };
}

/**
 * Creates a passive glowing Biomass Spore mesh.
 * @returns {THREE.Group}
 */
function createSporeMesh() {
  const group = new THREE.Group();

  const podMat = new THREE.MeshStandardMaterial({
    color: PALETTE.spore,
    emissive: PALETTE.sporeGlow,
    emissiveIntensity: 0.65,
    roughness: 0.45,
    flatShading: true,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: PALETTE.stalk,
    roughness: 0.85,
    flatShading: true,
  });

  const pod = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), podMat);
  pod.position.y = 0.55;
  pod.castShadow = true;
  group.add(pod);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.2, 6), baseMat);
  ring.position.y = 0.1;
  ring.receiveShadow = true;
  group.add(ring);

  return group;
}

/**
 * Creates a slow aggressive Chitin Mite mesh with cloned flashable materials.
 * @returns {{ group: THREE.Group, flashMaterials: { mat: THREE.MeshStandardMaterial, baseEmissive: number, baseIntensity: number }[] }}
 */
function createChitinMesh() {
  const group = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: PALETTE.chitinShell,
    roughness: 0.65,
    metalness: 0.15,
    flatShading: true,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: PALETTE.chitinDark,
    roughness: 0.9,
    flatShading: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: PALETTE.chitinEye,
    emissive: PALETTE.chitinEye,
    emissiveIntensity: 0.5,
    flatShading: true,
  });

  const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), shellMat);
  shell.scale.set(1.15, 0.68, 1.35);
  shell.position.y = 0.65;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  // Mandibles
  for (const side of [-1, 1]) {
    const mandible = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 4), darkMat);
    mandible.rotation.x = Math.PI / 2;
    mandible.rotation.z = side * 0.25;
    mandible.position.set(side * 0.28, 0.5, 0.95);
    mandible.castShadow = true;
    group.add(mandible);

    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), eyeMat);
    eye.position.set(side * 0.3, 0.72, 0.75);
    group.add(eye);
  }

  // 4 stubby chitin legs
  const legGeo = new THREE.BoxGeometry(0.16, 0.45, 0.16);
  for (const sx of [-0.65, 0.65]) {
    for (const sz of [-0.45, 0.45]) {
      const leg = new THREE.Mesh(legGeo, darkMat);
      leg.position.set(sx, 0.28, sz);
      leg.rotation.z = sx > 0 ? -0.35 : 0.35;
      leg.castShadow = true;
      group.add(leg);
    }
  }

  return {
    group,
    flashMaterials: [
      { mat: shellMat, baseEmissive: 0x000000, baseIntensity: 0 },
      { mat: darkMat, baseEmissive: 0x000000, baseIntensity: 0 },
    ],
  };
}

/**
 * Creates a fast agile Predator Runner mesh with cloned flashable materials.
 * @returns {{ group: THREE.Group, flashMaterials: { mat: THREE.MeshStandardMaterial, baseEmissive: number, baseIntensity: number }[] }}
 */
function createPredatorMesh() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: PALETTE.predatorBody,
    roughness: 0.7,
    flatShading: true,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: PALETTE.predatorCrest,
    roughness: 0.75,
    flatShading: true,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: PALETTE.predatorEye,
    emissive: PALETTE.predatorEye,
    emissiveIntensity: 0.75,
    flatShading: true,
  });

  const torsoGeo = new THREE.CapsuleGeometry(0.36, 0.85, 4, 6);
  torsoGeo.rotateX(Math.PI / 2);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 5), bodyMat);
  head.rotation.x = Math.PI / 2 + 0.15;
  head.position.set(0, 1.05, 0.82);
  head.castShadow = true;
  group.add(head);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 4), crestMat);
  crest.rotation.x = -0.55;
  crest.position.set(0, 1.32, 0.45);
  crest.castShadow = true;
  group.add(crest);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.15, 5), bodyMat);
  tail.rotation.x = -Math.PI / 2 + 0.12;
  tail.position.set(0, 0.92, -0.95);
  tail.castShadow = true;
  group.add(tail);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), eyeMat);
    eye.position.set(side * 0.2, 1.12, 0.78);
    group.add(eye);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 0.18), crestMat);
    leg.position.set(side * 0.34, 0.42, -0.05);
    leg.castShadow = true;
    group.add(leg);
  }

  return {
    group,
    flashMaterials: [
      { mat: bodyMat, baseEmissive: 0x000000, baseIntensity: 0 },
      { mat: crestMat, baseEmissive: 0x000000, baseIntensity: 0 },
    ],
  };
}

/**
 * Manages spawning, AI, combat, and respawning for all 3 DNA sources.
 * @param {THREE.Scene} scene
 * @param {() => number} rng
 */
function createEcosystem(scene, rng) {
  const spores = [];
  for (let i = 0; i < 14; i++) {
    const mesh = createSporeMesh();
    const { x, z } = pickSpawnPoint(rng);
    mesh.position.set(x, getTerrainHeight(x, z), z);
    scene.add(mesh);
    spores.push({
      mesh,
      active: true,
      respawnTimer: 0,
      phase: rng() * Math.PI * 2,
    });
  }

  const enemies = [];
  const enemyConfigs = [
    {
      kind: 'chitin',
      count: 7,
      maxHp: 30,
      patrolSpeed: 2.0,
      chaseSpeed: 4.3,
      detectRadius: 15,
      hitRadius: 1.55,
      damage: 10,
      dnaType: 'chitin',
      dnaAmount: 2,
      respawnDelay: 7,
      buildMesh: createChitinMesh,
    },
    {
      kind: 'predator',
      count: 5,
      maxHp: 45,
      patrolSpeed: 4.1,
      chaseSpeed: 8.6,
      detectRadius: 21,
      hitRadius: 1.5,
      damage: 16,
      dnaType: 'predator',
      dnaAmount: 3,
      respawnDelay: 9,
      buildMesh: createPredatorMesh,
    },
  ];

  for (const cfg of enemyConfigs) {
    for (let i = 0; i < cfg.count; i++) {
      const { group, flashMaterials } = cfg.buildMesh();
      const { x, z } = pickSpawnPoint(rng, new THREE.Vector3(0, 0, 0), 14);
      group.position.set(x, getTerrainHeight(x, z), z);
      scene.add(group);

      const wp = pickSpawnPoint(rng);
      enemies.push({
        ...cfg,
        group,
        flashMaterials,
        hp: cfg.maxHp,
        active: true,
        respawnTimer: 0,
        flashTimer: 0,
        hitInvulnTimer: 0,
        attackCooldown: 0,
        knockbackVel: new THREE.Vector3(),
        waypoint: new THREE.Vector2(wp.x, wp.z),
        animPhase: rng() * Math.PI * 2,
      });
    }
  }

  const tmpDir = new THREE.Vector3();
  const activeBeams = [];
  const broodDrones = [];

  function damageEnemy(enemy, damage, knockDir, knockForce, onCollectDna) {
    if (!enemy.active) return false;
    enemy.hp -= damage;
    enemy.hitInvulnTimer = 0.32;
    enemy.flashTimer = 0.14;
    enemy.knockbackVel.copy(knockDir).multiplyScalar(knockForce);

    if (enemy.hp <= 0) {
      enemy.active = false;
      enemy.group.visible = false;
      enemy.respawnTimer = enemy.respawnDelay;
      if (onCollectDna) {
        onCollectDna({ type: enemy.dnaType, amount: enemy.dnaAmount, heal: 0 });
      }
      return true;
    }
    return false;
  }

  function createBroodMesh() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: PALETTE.spore,
      emissive: PALETTE.sporeGlow,
      emissiveIntensity: 0.55,
      roughness: 0.5,
      flatShading: true,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: PALETTE.chitinDark,
      roughness: 0.8,
      flatShading: true,
    });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), bodyMat);
    body.castShadow = true;
    g.add(body);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), wingMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0, 0.32);
    g.add(beak);
    return g;
  }

  function triggerPlasmaBeam(origin, dir, damage, onCollectDna) {
    const range = 28;
    const beamGeo = new THREE.CylinderGeometry(0.22, 0.38, range, 6);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x76c7c0,
      transparent: true,
      opacity: 0.9,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    const normDir = dir.clone().setY(0).normalize();
    beamMesh.position
      .copy(origin)
      .addScaledVector(normDir, range * 0.5)
      .setY(origin.y + 1.0);
    beamMesh.rotation.y = Math.atan2(normDir.x, normDir.z);
    scene.add(beamMesh);
    activeBeams.push({ mesh: beamMesh, mat: beamMat, life: 0.24 });

    let hits = 0;
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (!enemy.active) continue;
      const toEnemyX = enemy.group.position.x - origin.x;
      const toEnemyZ = enemy.group.position.z - origin.z;
      const along = toEnemyX * normDir.x + toEnemyZ * normDir.z;
      if (along < 0 || along > range) continue;
      const perp = Math.abs(toEnemyX * -normDir.z + toEnemyZ * normDir.x);
      if (perp <= enemy.hitRadius + 1.35) {
        damageEnemy(enemy, damage, normDir, 20, onCollectDna);
        hits++;
      }
    }
    return hits;
  }

  function summonBrood(origin, count = 3, duration = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const mesh = createBroodMesh();
      mesh.position.set(
        origin.x + Math.cos(angle) * 2.2,
        getTerrainHeight(origin.x, origin.z) + 1.1,
        origin.z + Math.sin(angle) * 2.2
      );
      scene.add(mesh);
      broodDrones.push({
        mesh,
        life: duration,
        attackCooldown: 0,
        orbitAngle: angle,
      });
    }
  }

  return {
    triggerPlasmaBeam,
    summonBrood,
    update(elapsed, delta, playerContext) {
      // Update active plasma beam visuals
      for (let i = activeBeams.length - 1; i >= 0; i--) {
        const b = activeBeams[i];
        b.life -= delta;
        b.mat.opacity = Math.max(0, b.life / 0.24);
        b.mesh.scale.set(1 + (0.24 - b.life) * 2.5, 1 + (0.24 - b.life) * 2.5, 1);
        if (b.life <= 0) {
          scene.remove(b.mesh);
          b.mesh.geometry.dispose();
          b.mat.dispose();
          activeBeams.splice(i, 1);
        }
      }

      if (!playerContext) return;
      const {
        position: playerPos,
        isAttacking,
        attackDamage,
        isInvulnerable,
        onCollectDna,
        onPlayerHit,
        onPlayerHitEnemy,
      } = playerContext;

      // Update allied Bio-Hive Brood Drones
      for (let i = broodDrones.length - 1; i >= 0; i--) {
        const drone = broodDrones[i];
        drone.life -= delta;
        if (drone.attackCooldown > 0) drone.attackCooldown -= delta;
        if (drone.life <= 0) {
          scene.remove(drone.mesh);
          broodDrones.splice(i, 1);
          continue;
        }

        // Find nearest active enemy within 24 units
        let nearest = null;
        let nearestDist = 24;
        for (let e = 0; e < enemies.length; e++) {
          const en = enemies[e];
          if (!en.active) continue;
          const d = Math.hypot(
            en.group.position.x - drone.mesh.position.x,
            en.group.position.z - drone.mesh.position.z
          );
          if (d < nearestDist) {
            nearestDist = d;
            nearest = en;
          }
        }

        if (nearest) {
          const dx = nearest.group.position.x - drone.mesh.position.x;
          const dz = nearest.group.position.z - drone.mesh.position.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          drone.mesh.position.x += (dx / len) * 11 * delta;
          drone.mesh.position.z += (dz / len) * 11 * delta;
          drone.mesh.rotation.y = Math.atan2(dx, dz);

          if (len < nearest.hitRadius + 0.7 && drone.attackCooldown <= 0) {
            drone.attackCooldown = 0.75;
            tmpDir.set(dx / len, 0, dz / len);
            damageEnemy(nearest, 14, tmpDir, 10, onCollectDna);
          }
        } else {
          drone.orbitAngle += delta * 2.2;
          const tx = playerPos.x + Math.cos(drone.orbitAngle) * 2.6;
          const tz = playerPos.z + Math.sin(drone.orbitAngle) * 2.6;
          drone.mesh.position.x = THREE.MathUtils.lerp(drone.mesh.position.x, tx, delta * 5);
          drone.mesh.position.z = THREE.MathUtils.lerp(drone.mesh.position.z, tz, delta * 5);
        }

        drone.mesh.position.y =
          getTerrainHeight(drone.mesh.position.x, drone.mesh.position.z) +
          1.05 +
          Math.sin(elapsed * 6 + drone.orbitAngle) * 0.18;
      }

      // 1. Update Biomass Spores (Passive)
      for (let i = 0; i < spores.length; i++) {
        const spore = spores[i];
        if (!spore.active) {
          spore.respawnTimer -= delta;
          if (spore.respawnTimer <= 0) {
            const { x, z } = pickSpawnPoint(rng, playerPos, 10);
            spore.mesh.position.set(x, getTerrainHeight(x, z), z);
            spore.mesh.visible = true;
            spore.active = true;
          }
          continue;
        }

        spore.mesh.rotation.y += delta * 1.1;
        spore.mesh.children[0].position.y =
          0.55 + Math.sin(elapsed * 2.6 + spore.phase) * 0.1;

        const dist = Math.hypot(
          playerPos.x - spore.mesh.position.x,
          playerPos.z - spore.mesh.position.z
        );
        if (dist < 1.85) {
          spore.active = false;
          spore.mesh.visible = false;
          spore.respawnTimer = 5.5;
          onCollectDna({ type: 'basic', amount: 1, heal: 12 });
        }
      }

      // 2. Update Chitin Mites & Fast Predators
      for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (!enemy.active) {
          enemy.respawnTimer -= delta;
          if (enemy.respawnTimer <= 0) {
            const { x, z } = pickSpawnPoint(rng, playerPos, 18);
            enemy.group.position.set(x, getTerrainHeight(x, z), z);
            enemy.hp = enemy.maxHp;
            enemy.knockbackVel.set(0, 0, 0);
            enemy.flashTimer = 0;
            enemy.hitInvulnTimer = 0;
            enemy.attackCooldown = 0;
            enemy.group.visible = true;
            enemy.active = true;
          }
          continue;
        }

        if (enemy.hitInvulnTimer > 0) enemy.hitInvulnTimer -= delta;
        if (enemy.attackCooldown > 0) enemy.attackCooldown -= delta;

        // Hit flash visual feedback
        if (enemy.flashTimer > 0) {
          enemy.flashTimer -= delta;
          const isFlashing = enemy.flashTimer > 0;
          for (let m = 0; m < enemy.flashMaterials.length; m++) {
            const fm = enemy.flashMaterials[m];
            if (isFlashing) {
              fm.mat.emissive.setHex(0xffd699);
              fm.mat.emissiveIntensity = 1.1;
            } else {
              fm.mat.emissive.setHex(fm.baseEmissive);
              fm.mat.emissiveIntensity = fm.baseIntensity;
            }
          }
        }

        const pos = enemy.group.position;
        const dx = playerPos.x - pos.x;
        const dz = playerPos.z - pos.z;
        const distToPlayer = Math.hypot(dx, dz);

        // AI steering: chase if within detectRadius, else patrol
        let moveX = 0;
        let moveZ = 0;
        let moveSpeed = enemy.patrolSpeed;

        if (distToPlayer < enemy.detectRadius && distToPlayer > 0.01) {
          moveX = dx / distToPlayer;
          moveZ = dz / distToPlayer;
          moveSpeed = enemy.chaseSpeed;
        } else {
          const wdx = enemy.waypoint.x - pos.x;
          const wdz = enemy.waypoint.y - pos.z;
          const wDist = Math.hypot(wdx, wdz);
          if (wDist < 2.0) {
            const nextWp = pickSpawnPoint(rng);
            enemy.waypoint.set(nextWp.x, nextWp.z);
          } else {
            moveX = wdx / wDist;
            moveZ = wdz / wDist;
          }
        }

        // Apply AI movement + knockback decay
        pos.x += (moveX * moveSpeed + enemy.knockbackVel.x) * delta;
        pos.z += (moveZ * moveSpeed + enemy.knockbackVel.z) * delta;
        enemy.knockbackVel.multiplyScalar(Math.exp(-8 * delta));

        // Keep within arena bounds
        const r = Math.hypot(pos.x, pos.z);
        if (r > ARENA_SPAWN_RADIUS + 6) {
          const clampScale = (ARENA_SPAWN_RADIUS + 6) / r;
          pos.x *= clampScale;
          pos.z *= clampScale;
        }

        pos.y =
          getTerrainHeight(pos.x, pos.z) +
          Math.abs(Math.sin(elapsed * (enemy.kind === 'predator' ? 11 : 6) + enemy.animPhase)) *
            (enemy.kind === 'predator' ? 0.14 : 0.05);

        if (Math.hypot(moveX, moveZ) > 0.05) {
          enemy.group.rotation.y = Math.atan2(moveX, moveZ);
        }

        // Player <-> Enemy combat collision
        const updatedDist = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z);
        if (isAttacking && enemy.hitInvulnTimer <= 0 && updatedDist < enemy.hitRadius + 0.9) {
          tmpDir.set(pos.x - playerPos.x, 0, pos.z - playerPos.z);
          if (tmpDir.lengthSq() < 0.0001) tmpDir.set(0, 0, 1);
          tmpDir.normalize();

          damageEnemy(enemy, attackDamage, tmpDir, 18, onCollectDna);
          if (onPlayerHitEnemy) {
            onPlayerHitEnemy(attackDamage);
          }
        } else if (
          !isInvulnerable &&
          enemy.attackCooldown <= 0 &&
          updatedDist < enemy.hitRadius + 0.7
        ) {
          enemy.attackCooldown = 1.1;
          tmpDir.set(playerPos.x - pos.x, 0, playerPos.z - pos.z).normalize();
          onPlayerHit(enemy.damage, tmpDir);
        }
      }
    },
  };
}
