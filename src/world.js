import * as THREE from 'three';
import {
  generatePlanetSpecies,
  buildSpeciesMesh,
  buildRaceHumanoidMesh,
} from './speciesGenerator.js';
import { GALAXY_PLANETS } from './galaxy.js';
import {
  getTerrainTextures,
  getStoneTextures,
  getWoodBarkTextures,
  getMetalPanelTextures,
} from './textures.js';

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
  colonyTent: 0x4f6839,
  colonyLantern: 0xd9b84a,
  raiderWood: 0x3b261d,
  raiderBanner: 0xb83e26,
  artifactGlow: 0x76c7c0,
  alphaBody: 0x5c2318,
  alphaArmor: 0x2b1e19,
  alphaEye: 0xffaa33,
};

const ARENA_SPAWN_RADIUS = 225;
const SAFE_ZONE_RADIUS = 48;
const MID_ZONE_RADIUS = 140;
const MERCHANT_CAMP_POS = new THREE.Vector3(-135, 0, -85);
const RAIDER_CAMP_POS = new THREE.Vector3(145, 0, 80);
const WARP_GATE_POS = new THREE.Vector3(0, 0, -185);
const LEADER_SANCTUM_POS = new THREE.Vector3(0, 0, 175);
const CYBER_OUTPOST_POS = new THREE.Vector3(-90, 0, 130);
const TRIBAL_VILLAGES = [
  { x: -105, z: -75 },
  { x: 110, z: -65 },
  { x: -85, z: 105 },
];
const RAIDER_CITY_CENTER = { x: 105, z: 70 };
const CYBER_CITY_CENTER = { x: -100, z: 85 };

function getLeaderAnchor(planet) {
  if (planet.civilization === 'tribal') {
    return { x: TRIBAL_VILLAGES[0].x, z: TRIBAL_VILLAGES[0].z - 7 };
  }
  if (planet.civilization === 'raider') {
    return { x: RAIDER_CITY_CENTER.x, z: RAIDER_CITY_CENTER.z - 6 };
  }
  if (planet.civilization === 'cyber') {
    return { x: CYBER_CITY_CENTER.x, z: CYBER_CITY_CENTER.z - 6 };
  }
  return { x: LEADER_SANCTUM_POS.x, z: LEADER_SANCTUM_POS.z };
}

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
  const arenaMask = THREE.MathUtils.smoothstep(dist, 36, 130);
  const gentleWave =
    Math.sin(x * 0.032) * Math.cos(z * 0.032) * 3.2 +
    Math.sin(x * 0.08 + z * 0.06) * 0.9;
  const microContour = Math.sin(x * 0.16) * Math.cos(z * 0.15) * 0.16;
  const outerRim = Math.pow(THREE.MathUtils.clamp((dist - 242) / 55, 0, 1), 2) * 22;

  return microContour + gentleWave * arenaMask + outerRim;
}

/**
 * Builds the contoured low-poly terrain with organic vertex color blending.
 * @param {() => number} rng
 * @returns {THREE.Mesh}
 */
function createTerrain(rng) {
  const size = 600;
  const segments = 96;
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

  const { bumpMap: terrainBump } = getTerrainTextures(24, 24);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: terrainBump,
    bumpScale: 0.35,
    roughness: 0.9,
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

  // Broad basal stone slab
  const baseMat = materials[0];
  const baseSlab = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), baseMat);
  baseSlab.scale.set(1.3, 0.35, 1.15);
  baseSlab.position.y = 0.25;
  baseSlab.castShadow = true;
  baseSlab.receiveShadow = true;
  group.add(baseSlab);

  // 2-3 layered fractured outcrops
  const count = 2 + Math.floor(rng() * 2);
  for (let i = 0; i < count; i++) {
    const radius = 0.65 + rng() * 1.1;
    const geo =
      rng() > 0.45
        ? new THREE.DodecahedronGeometry(radius, 0)
        : new THREE.IcosahedronGeometry(radius, 0);
    const mat = materials[Math.floor(rng() * materials.length)];
    const rock = new THREE.Mesh(geo, mat);

    rock.scale.set(0.75 + rng() * 0.55, 0.7 + rng() * 0.85, 0.75 + rng() * 0.55);
    rock.position.set(
      (rng() - 0.5) * 1.4,
      0.35 + radius * rock.scale.y * 0.45,
      (rng() - 0.5) * 1.4
    );
    rock.rotation.set(rng() * 0.45, rng() * Math.PI * 2, rng() * 0.45);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Small pebble fragments around base
  for (let p = 0; p < 3; p++) {
    const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + rng() * 0.16, 0), materials[1]);
    const pa = (p / 3) * Math.PI * 2 + rng();
    peb.position.set(Math.cos(pa) * 1.35, 0.15, Math.sin(pa) * 1.35);
    peb.scale.set(1.2, 0.6, 1.0);
    group.add(peb);
  }

  return group;
}

/**
 * Creates a multi-tiered biopunk spore fungus with roots, jointed stalk, and layered cap.
 */
function createSporeFlora(rng, stalkMat, capMat) {
  const group = new THREE.Group();
  const height = 1.6 + rng() * 2.0;

  // Exposed surface roots
  for (let r = 0; r < 3; r++) {
    const ra = (r / 3) * Math.PI * 2;
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 5), stalkMat);
    root.position.set(Math.cos(ra) * 0.25, 0.18, Math.sin(ra) * 0.25);
    root.rotation.z = -Math.cos(ra) * 0.85;
    root.rotation.x = Math.sin(ra) * 0.85;
    group.add(root);
  }

  // Segmented / jointed stalk
  const tilt = (rng() - 0.5) * 0.16;
  const segH = height * 0.52;
  const lowerStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, segH, 8), stalkMat);
  lowerStalk.position.y = segH * 0.5;
  lowerStalk.rotation.z = tilt * 0.6;
  lowerStalk.castShadow = true;
  group.add(lowerStalk);

  const upperStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, segH, 8), stalkMat);
  upperStalk.position.set(-Math.sin(tilt * 0.6) * segH * 0.4, segH * 1.4, 0);
  upperStalk.rotation.z = tilt * 1.2;
  upperStalk.castShadow = true;
  group.add(upperStalk);

  // Layered mushroom cap (gill rim + main cap + crown nodule)
  const capRadius = 0.65 + rng() * 0.7;
  const capX = -Math.sin(tilt) * height * 0.5;
  const gill = new THREE.Mesh(
    new THREE.CylinderGeometry(capRadius * 0.85, capRadius * 0.95, 0.16, 10),
    stalkMat
  );
  gill.position.set(capX, height - 0.05, 0);
  gill.rotation.z = tilt;
  group.add(gill);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(capRadius, capRadius * 0.72, 10), capMat);
  cap.position.set(capX, height + capRadius * 0.28, 0);
  cap.rotation.z = tilt;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  return group;
}

/**
 * Creates a branching organic alien spire cluster with basal roots.
 */
function createTendrilSpire(rng, spireMat) {
  const group = new THREE.Group();
  const count = 2 + Math.floor(rng() * 3);

  for (let i = 0; i < count; i++) {
    const height = 1.4 + rng() * 2.2;
    const radius = 0.2 + rng() * 0.22;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), spireMat);
    const sx = (rng() - 0.5) * 0.65;
    const sz = (rng() - 0.5) * 0.65;
    spire.position.set(sx, height * 0.46, sz);
    spire.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
    spire.castShadow = true;
    spire.receiveShadow = true;
    group.add(spire);

    // Secondary offshoot branch
    if (i === 0) {
      const branch = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.55, height * 0.5, 6), spireMat);
      branch.position.set(sx + 0.22, height * 0.55, sz);
      branch.rotation.z = -0.55;
      group.add(branch);
    }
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

  // Warm dusk / muted ochre-moss atmosphere with expanded horizon fog
  scene.background = new THREE.Color(PALETTE.atmosphere);
  scene.fog = new THREE.FogExp2(PALETTE.atmosphere, 0.0042);

  // Hemisphere + Directional lighting with shadow map
  const hemiLight = new THREE.HemisphereLight(
    PALETTE.skyLight,
    PALETTE.groundBounce,
    0.85
  );
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(PALETTE.sunLight, 1.8);
  dirLight.position.set(55, 78, 42);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 220;
  dirLight.shadow.camera.left = -90;
  dirLight.shadow.camera.right = 90;
  dirLight.shadow.camera.top = 90;
  dirLight.shadow.camera.bottom = -90;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);
  scene.add(dirLight.target);

  // Terrain
  const terrain = createTerrain(rng);
  scene.add(terrain);

  // Centralized Collider Registry (circle & box/AABB)
  const worldColliders = [];

  function addCircleCollider(x, z, radius, scope = 'static', height = 3.5) {
    const topY = getTerrainHeight(x, z) + height;
    worldColliders.push({ type: 'circle', x, z, radius, scope, height, topY });
  }

  function addBoxCollider(x, z, width, depth, scope = 'static', height = 4.0) {
    const topY = getTerrainHeight(x, z) + height;
    worldColliders.push({
      type: 'box',
      x,
      z,
      halfW: width * 0.5,
      halfD: depth * 0.5,
      scope,
      height,
      topY,
    });
  }

  function clearPlanetColliders() {
    for (let i = worldColliders.length - 1; i >= 0; i--) {
      if (worldColliders[i].scope === 'planet') {
        worldColliders.splice(i, 1);
      }
    }
  }

  function isPositionBlocked(x, z, entityRadius = 1.4) {
    for (let i = 0; i < worldColliders.length; i++) {
      const c = worldColliders[i];
      if (c.type === 'circle') {
        const minDist = c.radius + entityRadius;
        const dx = x - c.x;
        const dz = z - c.z;
        if (dx * dx + dz * dz < minDist * minDist) return true;
      } else {
        if (
          Math.abs(x - c.x) < c.halfW + entityRadius &&
          Math.abs(z - c.z) < c.halfD + entityRadius
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function resolveCollision(pos, entityRadius = 0.85, _entityHeight = 1.6) {
    const STEP_TOLERANCE = 0.35;
    let supportY = getTerrainHeight(pos.x, pos.z);

    for (let i = 0; i < worldColliders.length; i++) {
      const c = worldColliders[i];
      if (c.type === 'circle') {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const minDist = c.radius + entityRadius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          if (pos.y >= c.topY - STEP_TOLERANCE) {
            if (c.topY > supportY) supportY = c.topY;
          } else if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = (minDist - dist) / dist;
            pos.x += dx * push;
            pos.z += dz * push;
          } else {
            pos.z += minDist;
          }
        }
      } else {
        const minX = c.x - c.halfW;
        const maxX = c.x + c.halfW;
        const minZ = c.z - c.halfD;
        const maxZ = c.z + c.halfD;

        const closestX = Math.max(minX, Math.min(pos.x, maxX));
        const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        const overlaps =
          distSq < entityRadius * entityRadius ||
          (pos.x >= minX && pos.x <= maxX && pos.z >= minZ && pos.z <= maxZ);

        if (overlaps) {
          if (pos.y >= c.topY - STEP_TOLERANCE) {
            if (c.topY > supportY) supportY = c.topY;
          } else if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = (entityRadius - dist) / dist;
            pos.x += dx * push;
            pos.z += dz * push;
          } else {
            const penLeft = Math.abs(pos.x - minX);
            const penRight = Math.abs(maxX - pos.x);
            const penTop = Math.abs(pos.z - minZ);
            const penBottom = Math.abs(maxZ - pos.z);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);

            if (minPen === penLeft) pos.x = minX - entityRadius;
            else if (minPen === penRight) pos.x = maxX + entityRadius;
            else if (minPen === penTop) pos.z = minZ - entityRadius;
            else pos.z = maxZ + entityRadius;
          }
        }
      }
    }

    return Math.max(supportY, getTerrainHeight(pos.x, pos.z));
  }

  // Shared materials for low-poly rocks & biopunk flora
  const { bumpMap: stoneBump } = getStoneTextures(2, 2);
  const rockMaterials = [
    new THREE.MeshStandardMaterial({
      color: PALETTE.rockDark,
      bumpMap: stoneBump,
      bumpScale: 0.25,
      roughness: 0.88,
      flatShading: true,
    }),
    new THREE.MeshStandardMaterial({
      color: PALETTE.rockWarm,
      bumpMap: stoneBump,
      bumpScale: 0.25,
      roughness: 0.86,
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

  for (let i = 0; i < 110; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 16 + rng() * 218;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = getTerrainHeight(x, z);

    const cluster = createRockCluster(rng, rockMaterials);
    cluster.position.set(x, y - 0.15, z);
    cluster.rotation.y = rng() * Math.PI * 2;
    scene.add(cluster);
    addCircleCollider(x, z, 1.5, 'static', 1.6);
  }

  for (let i = 0; i < 95; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 14 + rng() * 210;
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
    addCircleCollider(x, z, 0.75, 'static', 2.6);

    swayProps.push({
      mesh: flora,
      phase: rng() * Math.PI * 2,
      speed: 0.8 + rng() * 0.7,
      baseRotZ: flora.rotation.z,
    });
  }

  // Ground surface micro-details (InstancedMesh pebbles & short moss tufts = 2 draw calls)
  {
    const dummy = new THREE.Object3D();
    const pebbleInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      rockMaterials[0],
      140
    );
    for (let i = 0; i < 140; i++) {
      const a = rng() * Math.PI * 2;
      const d = 8 + rng() * 215;
      const px = Math.cos(a) * d;
      const pz = Math.sin(a) * d;
      dummy.position.set(px, getTerrainHeight(px, pz) + 0.08, pz);
      dummy.scale.set(0.8 + rng(), 0.45 + rng() * 0.4, 0.8 + rng());
      dummy.rotation.set(0, rng() * Math.PI, 0);
      dummy.updateMatrix();
      pebbleInst.setMatrixAt(i, dummy.matrix);
    }
    pebbleInst.receiveShadow = true;
    scene.add(pebbleInst);

    const mossInst = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.22, 0.48, 5),
      stalkMat,
      160
    );
    for (let i = 0; i < 160; i++) {
      const a = rng() * Math.PI * 2;
      const d = 6 + rng() * 215;
      const mx = Math.cos(a) * d;
      const mz = Math.sin(a) * d;
      dummy.position.set(mx, getTerrainHeight(mx, mz) + 0.2, mz);
      dummy.scale.set(0.8 + rng() * 0.7, 0.7 + rng() * 0.8, 0.8 + rng() * 0.7);
      dummy.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI, (rng() - 0.5) * 0.2);
      dummy.updateMatrix();
      mossInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(mossInst);
  }

  // Ecosystem: 3 DNA sources, 2 Outposts (Merchant & Raider), & Alpha Mini-Boss
  const ecosystem = createEcosystem(scene, rng, {
    resolveCollision,
    isPositionBlocked,
    addCircleCollider,
    addBoxCollider,
  });

  // Warp Gate / Ark Organik at northern edge
  const warpGate = buildWarpGate(scene);
  addCircleCollider(WARP_GATE_POS.x - 2.8, WARP_GATE_POS.z, 1.1, 'static');
  addCircleCollider(WARP_GATE_POS.x + 2.8, WARP_GATE_POS.z, 1.1, 'static');

  // Dynamic per-planet themed architecture, props, landmarks, & Leader Fortress
  const planetThemeGroup = new THREE.Group();
  scene.add(planetThemeGroup);
  const hoverPatrolProps = [];
  const movingVehicles = [];

  function clearGroupRecursive(grp) {
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
    hoverPatrolProps.length = 0;
    movingVehicles.length = 0;
  }

  function rebuildPlanetArchitecture(planet) {
    clearGroupRecursive(planetThemeGroup);
    clearPlanetColliders();
    const themeRng = createRng(planet.seed + 777);
    const civ = planet.civilization;
    const pal = planet.palette;

    const { bumpMap: stoneBumpTex } = getStoneTextures(2, 2);
    const { bumpMap: woodBumpTex } = getWoodBarkTextures(2, 2);
    const { bumpMap: metalBumpTex } = getMetalPanelTextures(2, 2);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: pal.ochre,
      bumpMap: stoneBumpTex,
      bumpScale: 0.25,
      roughness: 0.88,
      flatShading: true,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: pal.terracotta,
      bumpMap: woodBumpTex,
      bumpScale: 0.2,
      roughness: 0.82,
      flatShading: true,
    });
    const glowMat = new THREE.MeshPhysicalMaterial({
      color: pal.capGlow,
      emissive: pal.capGlow,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      clearcoat: 0.65,
      flatShading: true,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xcbb99e,
      roughness: 0.82,
      flatShading: true,
    });
    const rustMat = new THREE.MeshStandardMaterial({
      color: 0x6b3a28,
      bumpMap: metalBumpTex,
      bumpScale: 0.18,
      metalness: 0.55,
      roughness: 0.65,
      flatShading: true,
    });
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: 0x5c6670,
      bumpMap: metalBumpTex,
      bumpScale: 0.15,
      metalness: 0.78,
      roughness: 0.28,
      clearcoat: 0.35,
      flatShading: true,
    });

    // 1. Build 2 Tall Landmarks visible from afar
    const landmarkSpots = [
      { x: 95, z: -105 },
      { x: -115, z: 75 },
    ];
    for (let i = 0; i < landmarkSpots.length; i++) {
      const { x, z } = landmarkSpots[i];
      const lm = new THREE.Group();
      lm.position.set(x, getTerrainHeight(x, z), z);

      if (civ === 'wild') {
        // Colossal Crystal Spire or World-Spore Tree
        if (i === 0) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.6, 20, 7), stoneMat);
          trunk.position.y = 10;
          trunk.castShadow = true;
          lm.add(trunk);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(11, 8, 8), glowMat);
          cap.position.y = 22;
          cap.castShadow = true;
          lm.add(cap);
        } else {
          const crystal = new THREE.Mesh(new THREE.ConeGeometry(4.5, 32, 6), glowMat);
          crystal.position.y = 15;
          crystal.rotation.z = 0.08;
          crystal.castShadow = true;
          lm.add(crystal);
        }
      } else if (civ === 'tribal') {
        // Grand Tribal Totem Spire & Elder Canopy
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, 28, 6), stoneMat);
        pole.position.y = 14;
        pole.castShadow = true;
        lm.add(pole);
        for (let t = 0; t < 3; t++) {
          const ring = new THREE.Mesh(new THREE.BoxGeometry(5.5 - t, 2.2, 5.5 - t), boneMat);
          ring.position.y = 10 + t * 6.5;
          lm.add(ring);
        }
        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), glowMat);
        crown.position.y = 29.5;
        lm.add(crown);
      } else if (civ === 'raider') {
        // Rusted Iron Citadel Spire / Crashed Dreadnought Fin
        const fin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 30, 8.5), rustMat);
        fin.position.y = 14;
        fin.rotation.z = i === 0 ? 0.12 : -0.15;
        fin.castShadow = true;
        lm.add(fin);
        const beacon = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.5, 5), glowMat);
        beacon.position.y = 29;
        lm.add(beacon);
      } else {
        // Cyber Monolith & Orbital Relay Spire
        const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 34, 5.2), metalMat);
        tower.position.y = 17;
        tower.castShadow = true;
        lm.add(tower);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.45, 5, 10), glowMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 28;
        lm.add(ring);
      }
      if (civ === 'cyber') addBoxCollider(x, z, 5.4, 5.4, 'planet');
      else if (civ === 'raider') addBoxCollider(x, z, 4.0, 8.6, 'planet');
      else addCircleCollider(x, z, 3.8, 'planet');
      planetThemeGroup.add(lm);
    }

    // Helper to place a race-adapted building/hut & register its collider
    function placeRaceStructure(raceId, px, pz, rotY = 0) {
      const py = getTerrainHeight(px, pz);
      const b = new THREE.Group();
      b.position.set(px, py, pz);
      b.rotation.y = rotY;

      if (raceId === 'elf') {
        for (const sx of [-1.2, 1.2]) {
          for (const sz of [-1.2, 1.2]) {
            const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 5), stoneMat);
            stilt.position.set(sx, 1.1, sz);
            b.add(stilt);
          }
        }
        const cabin = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 2.0, 7), accentMat);
        cabin.position.y = 3.1;
        cabin.castShadow = true;
        b.add(cabin);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.4, 7), glowMat);
        roof.position.y = 5.2;
        b.add(roof);
        addCircleCollider(px, pz, 2.4, 'planet');
      } else if (raceId === 'orc') {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 6), rustMat);
        tent.position.y = 1.6;
        tent.castShadow = true;
        b.add(tent);
        addCircleCollider(px, pz, 2.6, 'planet');
      } else if (raceId === 'dwarf') {
        const house = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 3.8), stoneMat);
        house.position.y = 1.6;
        house.castShadow = true;
        b.add(house);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.5, 4.1), metalMat);
        trim.position.y = 3.35;
        b.add(trim);
        const grate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.15), metalMat);
        grate.position.set(0, 1.8, 1.94);
        b.add(grate);
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.2, 6), rustMat);
        vent.position.set(1.1, 4.0, -0.8);
        b.add(vent);
        addBoxCollider(px, pz, 4.0, 4.0, 'planet', 3.6);
      } else if (raceId === 'vampir') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 2.6), rustMat);
        base.position.y = 2.6;
        base.castShadow = true;
        b.add(base);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.2, 4), stoneMat);
        spire.position.y = 7.2;
        spire.rotation.y = Math.PI / 4;
        b.add(spire);
        const slit = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 0.15), glowMat);
        slit.position.set(0, 3.2, 1.32);
        b.add(slit);
        addBoxCollider(px, pz, 2.8, 2.8, 'planet', 6.5);
      } else {
        const hut = new THREE.Mesh(new THREE.ConeGeometry(2.5, 3.0, 7), accentMat);
        hut.position.y = 1.5;
        hut.castShadow = true;
        b.add(hut);
        // Wooden pole frame & binding rope ring
        for (let p = 0; p < 3; p++) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 5), boneMat);
          pole.position.y = 1.9;
          pole.rotation.z = (p - 1) * 0.24;
          b.add(pole);
        }
        const rope = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 4, 10), boneMat);
        rope.rotation.x = Math.PI / 2;
        rope.position.y = 1.4;
        b.add(rope);
        addCircleCollider(px, pz, 2.5, 'planet', 3.0);
      }

      planetThemeGroup.add(b);
    }

    function createHovercraftMesh() {
      const craft = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.85, 4.8), metalMat);
      hull.castShadow = true;
      craft.add(hull);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.4, 4), metalMat);
      nose.rotation.x = Math.PI / 2;
      nose.rotation.y = Math.PI / 4;
      nose.position.set(0, 0, 2.9);
      craft.add(nose);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 2.2), glowMat);
      canopy.position.set(0, 0.62, 0.3);
      craft.add(canopy);
      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 3.0, 8), metalMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 1.48, -0.08, -0.3);
        craft.add(pod);
        const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.4, 8), glowMat);
        thruster.rotation.x = Math.PI / 2;
        thruster.position.set(side * 1.48, -0.08, -1.9);
        craft.add(thruster);
      }
      return craft;
    }

    // 2. Civilization-Specific Map Layout
    if (civ === 'wild') {
      // Wild planets keep natural craters, giant skeletons, mushrooms & crystals
      for (let i = 0; i < 42; i++) {
        const a = themeRng() * Math.PI * 2;
        const d = 38 + themeRng() * 175;
        const px = Math.cos(a) * d;
        const pz = Math.sin(a) * d;
        const py = getTerrainHeight(px, pz);

        const prop = new THREE.Group();
        prop.position.set(px, py, pz);
        prop.rotation.y = themeRng() * Math.PI * 2;

        const roll = themeRng();
        if (roll < 0.35) {
          for (let s = 0; s < 6; s++) {
            const sa = (s / 6) * Math.PI * 2;
            const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), stoneMat);
            slab.position.set(Math.cos(sa) * 3.2, 0.3, Math.sin(sa) * 3.2);
            slab.scale.set(1.3, 0.5, 1.1);
            prop.add(slab);
          }
          addCircleCollider(px, pz, 3.6, 'planet', 1.1);
        } else if (roll < 0.7) {
          for (let r = 0; r < 3; r++) {
            const rib = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 5, 8, Math.PI), boneMat);
            rib.position.set(0, 0.2, -1.6 + r * 1.6);
            rib.castShadow = true;
            prop.add(rib);
          }
          addCircleCollider(px, pz, 2.2, 'planet', 2.2);
        } else {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.65, 3.6, 6), stoneMat);
          stem.position.y = 1.8;
          prop.add(stem);
          const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.6, 7), glowMat);
          cap.position.y = 4.0;
          prop.add(cap);
          addCircleCollider(px, pz, 1.1, 'planet', 4.2);
        }
        planetThemeGroup.add(prop);
      }
    } else if (civ === 'tribal') {
      // 3 Small Tribal Villages with stone-ringed bonfires, crossed logs, footpaths & huts
      for (const village of TRIBAL_VILLAGES) {
        const vy = getTerrainHeight(village.x, village.z);
        const fireGroup = new THREE.Group();
        fireGroup.position.set(village.x, vy, village.z);
        const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 0.45, 8), stoneMat);
        pit.position.y = 0.22;
        fireGroup.add(pit);
        for (const rot of [-0.6, 0.6]) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.2, 6), accentMat);
          log.rotation.z = Math.PI / 2;
          log.rotation.y = rot;
          log.position.y = 0.52;
          fireGroup.add(log);
        }
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.1, 6), glowMat);
        flame.position.y = 1.35;
        fireGroup.add(flame);
        const fireLight = new THREE.PointLight(pal.capGlow, 2.4, 24, 1.5);
        fireLight.position.y = 2.4;
        fireGroup.add(fireLight);
        planetThemeGroup.add(fireGroup);
        addCircleCollider(village.x, village.z, 2.0, 'planet', 1.5);

        const hutCount = 5;
        for (let h = 0; h < hutCount; h++) {
          const a = (h / hutCount) * Math.PI * 2 + 0.3;
          const hx = village.x + Math.cos(a) * 12.5;
          const hz = village.z + Math.sin(a) * 12.5;
          // Dirt footpath strip toward central bonfire
          const path = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 8.5), stoneMat);
          path.position.set(
            village.x + Math.cos(a) * 6.2,
            vy + 0.05,
            village.z + Math.sin(a) * 6.2
          );
          path.rotation.y = -a + Math.PI / 2;
          planetThemeGroup.add(path);
          placeRaceStructure(planet.dominantRace, hx, hz, -a + Math.PI / 2);
        }
      }
    } else if (civ === 'raider') {
      // 1 Dense Walled Raider City with alleys, buildings & 4 perimeter gates
      const cx = RAIDER_CITY_CENTER.x;
      const cz = RAIDER_CITY_CENTER.z;
      const half = 30;
      const wallMat = planet.dominantRace === 'vampir' ? stoneMat : rustMat;

      // Perimeter wall segments leaving 10-unit wide gates on N/S/E/W
      const wallSegments = [
        { x: cx - 18, z: cz - half, w: 24, d: 2.2 },
        { x: cx + 18, z: cz - half, w: 24, d: 2.2 },
        { x: cx - 18, z: cz + half, w: 24, d: 2.2 },
        { x: cx + 18, z: cz + half, w: 24, d: 2.2 },
        { x: cx - half, z: cz - 18, w: 2.2, d: 24 },
        { x: cx - half, z: cz + 18, w: 2.2, d: 24 },
        { x: cx + half, z: cz - 18, w: 2.2, d: 24 },
        { x: cx + half, z: cz + 18, w: 2.2, d: 24 },
      ];
      for (const seg of wallSegments) {
        const wy = getTerrainHeight(seg.x, seg.z);
        const wall = new THREE.Mesh(new THREE.BoxGeometry(seg.w, 4.6, seg.d), wallMat);
        wall.position.set(seg.x, wy + 2.2, seg.z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        planetThemeGroup.add(wall);
        addBoxCollider(seg.x, seg.z, seg.w, seg.d, 'planet');
      }

      // Dense inner city blocks forming alleys
      const blockOffsets = [
        [-16, -16], [16, -16],
        [-16, 16], [16, 16],
        [-16, 0], [16, 0],
        [0, -16], [0, 16],
      ];
      for (const [ox, oz] of blockOffsets) {
        placeRaceStructure(planet.dominantRace, cx + ox, cz + oz, 0);
      }

      // Central Raider plaza beacon
      const py = getTerrainHeight(cx, cz);
      const plazaFire = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.0, 5), glowMat);
      plazaFire.position.set(cx, py + 1.5, cz);
      planetThemeGroup.add(plazaFire);
      addCircleCollider(cx, cz, 1.8, 'planet');
    } else {
      // Cyber: Futuristic City Complex with skyscrapers, light avenues, domes & hovercrafts
      const cx = CYBER_CITY_CENTER.x;
      const cz = CYBER_CITY_CENTER.z;
      const cy = getTerrainHeight(cx, cz);

      // Cross illuminated avenues
      for (const isX of [true, false]) {
        const road = new THREE.Mesh(
          new THREE.BoxGeometry(isX ? 74 : 4.5, 0.12, isX ? 4.5 : 74),
          glowMat
        );
        road.position.set(cx, cy + 0.08, cz);
        planetThemeGroup.add(road);
      }

      // Tall geometric skyscrapers in 4 quadrants
      const towerSpots = [
        [-16, -16, 14], [16, -16, 18],
        [-16, 16, 16], [16, 16, 12],
        [-28, -14, 10], [28, 14, 11],
      ];
      for (const [ox, oz, h] of towerSpots) {
        const tx = cx + ox;
        const tz = cz + oz;
        const ty = getTerrainHeight(tx, tz);
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(5.6, h, 5.6), metalMat);
        bldg.position.set(tx, ty + h * 0.5, tz);
        bldg.castShadow = true;
        planetThemeGroup.add(bldg);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.45, 5.9), glowMat);
        trim.position.set(tx, ty + h - 0.8, tz);
        planetThemeGroup.add(trim);
        // Cooling fins / balconies + rooftop antenna
        for (let f = 1; f <= 3; f++) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.22, 6.3), metalMat);
          fin.position.set(tx, ty + (h * f) / 4, tz);
          planetThemeGroup.add(fin);
        }
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.6, 5), metalMat);
        ant.position.set(tx, ty + h + 1.8, tz);
        planetThemeGroup.add(ant);
        addBoxCollider(tx, tz, 5.8, 5.8, 'planet', h);
      }

      // 2 Energy Domes
      for (const [ox, oz] of [[-26, 22], [26, -22]]) {
        const dx = cx + ox;
        const dz = cz + oz;
        const dy = getTerrainHeight(dx, dz);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(3.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
          metalMat
        );
        dome.position.set(dx, dy, dz);
        dome.castShadow = true;
        planetThemeGroup.add(dome);
        addCircleCollider(dx, dz, 3.5, 'planet');
      }

      // 4 Parked Futuristic Hovercrafts (with colliders)
      const parkedSpots = [
        [cx - 8, cz - 5.5, Math.PI / 2],
        [cx + 8, cz + 5.5, -Math.PI / 2],
        [cx - 5.5, cz + 12, 0],
        [cx + 5.5, cz - 12, Math.PI],
      ];
      for (const [hx, hz, ry] of parkedSpots) {
        const hy = getTerrainHeight(hx, hz);
        const craft = createHovercraftMesh();
        craft.position.set(hx, hy + 0.7, hz);
        craft.rotation.y = ry;
        planetThemeGroup.add(craft);
        addBoxCollider(hx, hz, 3.6, 4.8, 'planet', 1.6);
      }

      // 3 Moving Futuristic Hovercrafts gliding along avenues
      for (let m = 0; m < 3; m++) {
        const craft = createHovercraftMesh();
        const axis = m % 2 === 0 ? 'x' : 'z';
        const baseY = cy + 4.8 + m * 2.2;
        craft.position.set(cx, baseY, cz + (m - 1) * 5);
        planetThemeGroup.add(craft);
        movingVehicles.push({
          mesh: craft,
          axis,
          cx,
          cz: cz + (m - 1) * 5,
          baseY,
          span: 32,
          speed: 0.45 + m * 0.12,
          t: m * 1.8,
        });
      }
    }

    // 3. Leader Headquarters / Fortress Architecture (per civilization)
    const leaderSpot = getLeaderAnchor(planet);
    if (civ === 'wild') {
      const fortress = new THREE.Group();
      fortress.position.set(
        leaderSpot.x,
        getTerrainHeight(leaderSpot.x, leaderSpot.z),
        leaderSpot.z
      );
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.2, 0.6, 8), stoneMat);
      dais.position.y = 0.25;
      dais.receiveShadow = true;
      fortress.add(dais);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        if (Math.abs(a + Math.PI / 2) < 0.55) continue;
        const px = Math.cos(a) * 6.8;
        const pz = Math.sin(a) * 6.8;
        const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.9, 5.2, 5), glowMat);
        crystal.position.set(px, 2.5, pz);
        crystal.castShadow = true;
        fortress.add(crystal);
        addCircleCollider(leaderSpot.x + px, leaderSpot.z + pz, 1.0, 'planet');
      }
      planetThemeGroup.add(fortress);
    } else if (civ === 'tribal') {
      // Grand Chieftain Hall behind leaderSpot
      const hqX = leaderSpot.x;
      const hqZ = leaderSpot.z - 12;
      const hq = new THREE.Group();
      hq.position.set(hqX, getTerrainHeight(hqX, hqZ), hqZ);
      const hall = new THREE.Mesh(new THREE.ConeGeometry(5.2, 6.4, 7), accentMat);
      hall.position.y = 3.2;
      hall.castShadow = true;
      hq.add(hall);
      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), glowMat);
      crown.position.y = 6.8;
      hq.add(crown);
      planetThemeGroup.add(hq);
      addCircleCollider(hqX, hqZ, 5.0, 'planet');
    } else if (civ === 'raider') {
      // Raider Command Fortress behind leaderSpot
      const hqX = leaderSpot.x;
      const hqZ = leaderSpot.z - 11;
      const hq = new THREE.Group();
      hq.position.set(hqX, getTerrainHeight(hqX, hqZ), hqZ);
      const keep = new THREE.Mesh(new THREE.BoxGeometry(8.2, 6.4, 6.4), rustMat);
      keep.position.y = 3.2;
      keep.castShadow = true;
      hq.add(keep);
      const battlement = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.0, 7.0), stoneMat);
      battlement.position.y = 6.6;
      hq.add(battlement);
      planetThemeGroup.add(hq);
      addBoxCollider(hqX, hqZ, 8.4, 6.6, 'planet');
    } else {
      // Cyber Grand Citadel Building behind leaderSpot
      const hqX = leaderSpot.x;
      const hqZ = leaderSpot.z - 11;
      const hq = new THREE.Group();
      hq.position.set(hqX, getTerrainHeight(hqX, hqZ), hqZ);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(8.0, 14.0, 8.0), metalMat);
      tower.position.y = 7.0;
      tower.castShadow = true;
      hq.add(tower);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.35, 5, 12), glowMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 11.5;
      hq.add(halo);
      planetThemeGroup.add(hq);
      addBoxCollider(hqX, hqZ, 8.2, 8.2, 'planet');
    }
  }

  // Lightweight Atmospheric Particle System (180 drifting spores / dust / sparks)
  const PARTICLE_COUNT = 180;
  const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
  const particleSpeeds = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particlePositions[i * 3] = (rng() - 0.5) * 90;
    particlePositions[i * 3 + 1] = 0.8 + rng() * 14;
    particlePositions[i * 3 + 2] = (rng() - 0.5) * 90;
    particleSpeeds[i] = 0.4 + rng() * 0.9;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: PALETTE.capGlow,
    size: 0.35,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const atmosphereParticles = new THREE.Points(particleGeo, particleMat);
  scene.add(atmosphereParticles);
  let particleRiseSpeed = 0.45;

  function applyPlanet(planetIndex, planetStatus = null) {
    const planet = GALAXY_PLANETS[planetIndex % GALAXY_PLANETS.length];
    const pal = planet.palette;
    particleMat.color.setHex(pal.capGlow);
    particleRiseSpeed =
      planet.civilization === 'cyber' ? 1.1 : planet.civilization === 'raider' ? 0.65 : 0.35;
    scene.background.setHex(pal.atmosphere);
    scene.fog.color.setHex(pal.atmosphere);
    hemiLight.color.setHex(pal.skyLight);
    hemiLight.groundColor.setHex(pal.groundBounce);
    dirLight.color.setHex(pal.sunLight);
    capMat.emissive.setHex(pal.capGlow);
    spireMat.color.setHex(pal.terracotta);

    // Recolor terrain vertex colors for the planet
    const positions = terrain.geometry.attributes.position;
    const colors = terrain.geometry.attributes.color;
    const ochreC = new THREE.Color(pal.ochre);
    const mossC = new THREE.Color(pal.moss);
    const terraC = new THREE.Color(pal.terracotta);
    const tmpC = new THREE.Color();

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);
      const mossBlend = THREE.MathUtils.clamp(0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.04), 0, 1);
      const heightBlend = THREE.MathUtils.clamp((y - 0.8) / 5.5, 0, 1);
      tmpC.copy(ochreC).lerp(mossC, mossBlend * 0.65).lerp(terraC, heightBlend * 0.7);
      colors.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    colors.needsUpdate = true;

    rebuildPlanetArchitecture(planet);
    ecosystem.setPlanet(planet, planetStatus);
    return planet;
  }

  // Initialize default planet 0
  applyPlanet(0);

  return {
    update(elapsed, delta, playerContext) {
      for (let i = 0; i < swayProps.length; i++) {
        const item = swayProps[i];
        item.mesh.rotation.z =
          item.baseRotZ + Math.sin(elapsed * item.speed + item.phase) * 0.025;
      }
      for (let i = 0; i < hoverPatrolProps.length; i++) {
        const h = hoverPatrolProps[i];
        h.mesh.position.y = h.baseY + Math.sin(elapsed * 2.5 + h.phase) * 0.45;
        h.mesh.rotation.y += delta * 1.4;
      }
      for (let i = 0; i < movingVehicles.length; i++) {
        const v = movingVehicles[i];
        v.t += delta * v.speed;
        const offset = Math.sin(v.t) * v.span;
        if (v.axis === 'x') {
          v.mesh.position.x = v.cx + offset;
          v.mesh.rotation.y = Math.cos(v.t) >= 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          v.mesh.position.z = v.cz + offset;
          v.mesh.rotation.y = Math.cos(v.t) >= 0 ? 0 : Math.PI;
        }
        v.mesh.position.y = v.baseY + Math.sin(elapsed * 3.5 + i) * 0.25;
      }
      if (playerContext && playerContext.position) {
        const px = playerContext.position.x;
        const pz = playerContext.position.z;
        dirLight.position.set(px + 55, 78, pz + 42);
        dirLight.target.position.set(px, 0, pz);

        // Update atmospheric particles around player
        const posAttr = particleGeo.attributes.position;
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          let x = posAttr.getX(i) + Math.sin(elapsed * 0.6 + i) * delta * 0.5;
          let y = posAttr.getY(i) + particleSpeeds[i] * particleRiseSpeed * delta;
          let z = posAttr.getZ(i) + Math.cos(elapsed * 0.5 + i) * delta * 0.5;

          if (y > 16) y = 0.8;
          if (x - px > 45) x -= 90;
          else if (x - px < -45) x += 90;
          if (z - pz > 45) z -= 90;
          else if (z - pz < -45) z += 90;

          posAttr.setXYZ(i, x, y, z);
        }
        posAttr.needsUpdate = true;
      }
      warpGate.update(elapsed, delta, playerContext ? playerContext.warpUnlocked : false);
      ecosystem.update(elapsed, delta, playerContext);
    },
    triggerPlasmaBeam: ecosystem.triggerPlasmaBeam,
    summonBrood: ecosystem.summonBrood,
    isNearMerchantCamp: ecosystem.isNearMerchantCamp,
    getNearestInteractable: ecosystem.getNearestInteractable,
    getNearbyLeader: ecosystem.getNearbyLeader,
    provokeLeader: ecosystem.provokeLeader,
    pacifyLeader: ecosystem.pacifyLeader,
    recruitEnemy: ecosystem.recruitEnemy,
    getSquadStats: ecosystem.getSquadStats,
    getRadarTargets: ecosystem.getRadarTargets,
    resolveCollision,
    isNearWarpGate(pos) {
      if (!pos) return false;
      return Math.hypot(pos.x - WARP_GATE_POS.x, pos.z - WARP_GATE_POS.z) < 7.5;
    },
    applyPlanet,
    getSpeciesCatalog: ecosystem.getSpeciesCatalog,
  };
}

function buildWarpGate(scene) {
  const gate = new THREE.Group();
  const gx = WARP_GATE_POS.x;
  const gz = WARP_GATE_POS.z;
  gate.position.set(gx, getTerrainHeight(gx, gz), gz);

  const pillarMat = new THREE.MeshStandardMaterial({
    color: PALETTE.rockDark,
    roughness: 0.75,
    flatShading: true,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: PALETTE.artifactGlow,
    emissive: PALETTE.artifactGlow,
    emissiveIntensity: 0.3,
    roughness: 0.3,
    flatShading: true,
  });

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 6.2, 6), pillarMat);
    pillar.position.set(side * 2.8, 3.0, 0);
    pillar.rotation.z = side * 0.14;
    pillar.castShadow = true;
    gate.add(pillar);
  }

  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.28, 5, 10, Math.PI), pillarMat);
  arch.position.set(0, 4.4, 0);
  arch.castShadow = true;
  gate.add(arch);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), ringMat);
  core.position.set(0, 3.4, 0);
  gate.add(core);

  const light = new THREE.PointLight(PALETTE.artifactGlow, 1.2, 18, 1.5);
  light.position.set(0, 3.4, 0);
  gate.add(light);

  scene.add(gate);

  return {
    update(elapsed, delta, unlocked) {
      core.rotation.y += delta * (unlocked ? 2.4 : 0.5);
      core.rotation.x = Math.sin(elapsed * 1.4) * 0.25;
      ringMat.emissiveIntensity = unlocked ? 1.15 + Math.sin(elapsed * 4) * 0.25 : 0.2;
      light.intensity = unlocked ? 3.2 : 0.8;
    },
  };
}

/**
 * Picks a random spawn point on the arena away from the player.
 * @param {() => number} rng
 * @param {THREE.Vector3 | null} avoidPos
 * @param {number} minDistFromAvoid
 * @returns {{ x: number, z: number }}
 */
function pickSpawnPoint(
  rng,
  avoidPos = null,
  minDistFromAvoid = 14,
  minRadius = 8,
  maxRadius = ARENA_SPAWN_RADIUS
) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = minRadius + rng() * Math.max(4, maxRadius - minRadius);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (!avoidPos || Math.hypot(x - avoidPos.x, z - avoidPos.z) >= minDistFromAvoid) {
      return { x, z };
    }
  }
  const fallbackAngle = rng() * Math.PI * 2;
  const fallbackDist = (minRadius + maxRadius) * 0.5;
  return {
    x: Math.cos(fallbackAngle) * fallbackDist,
    z: Math.sin(fallbackAngle) * fallbackDist,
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
function createEcosystem(
  scene,
  rng,
  { resolveCollision, isPositionBlocked, addCircleCollider, addBoxCollider }
) {
  const spores = [];
  for (let i = 0; i < 12; i++) {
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
      count: 4,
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
      count: 3,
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
    const zoneMin = cfg.kind === 'predator' ? MID_ZONE_RADIUS : SAFE_ZONE_RADIUS + 8;
    const zoneMax = cfg.kind === 'predator' ? ARENA_SPAWN_RADIUS : MID_ZONE_RADIUS + 20;
    for (let i = 0; i < cfg.count; i++) {
      const { group, flashMaterials } = cfg.buildMesh();
      const { x, z } = pickSpawnPoint(rng, new THREE.Vector3(0, 0, 0), SAFE_ZONE_RADIUS + 6, zoneMin, zoneMax);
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

  // 1. Outpost Structures
  function buildMerchantOutpost() {
    const camp = new THREE.Group();
    const cx = MERCHANT_CAMP_POS.x;
    const cz = MERCHANT_CAMP_POS.z;
    camp.position.set(cx, getTerrainHeight(cx, cz), cz);

    const tentMat = new THREE.MeshStandardMaterial({
      color: PALETTE.colonyTent,
      roughness: 0.85,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.rockWarm,
      roughness: 0.88,
      flatShading: true,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: PALETTE.colonyLantern,
      emissive: PALETTE.colonyLantern,
      emissiveIntensity: 0.85,
      flatShading: true,
    });

    // Organic spore domes
    const domeOffsets = [
      { x: -3.2, z: -2.0, s: 1.2 },
      { x: 3.4, z: -1.6, s: 0.95 },
      { x: 0.2, z: -4.2, s: 1.35 },
    ];
    for (const d of domeOffsets) {
      const dome = new THREE.Mesh(
        new THREE.ConeGeometry(2.0 * d.s, 2.5 * d.s, 6),
        tentMat
      );
      dome.position.set(d.x, 1.15 * d.s, d.z);
      dome.castShadow = true;
      dome.receiveShadow = true;
      camp.add(dome);
      addCircleCollider(cx + d.x, cz + d.z, 1.9 * d.s, 'static');
    }

    // Crystal trade totem & warm lantern
    const totem = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 3.2, 6), trimMat);
    totem.position.set(0, 1.6, 0.4);
    totem.castShadow = true;
    camp.add(totem);
    addCircleCollider(cx, cz + 0.4, 0.9, 'static');

    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), lanternMat);
    lantern.position.set(0, 3.6, 0.4);
    camp.add(lantern);

    const campLight = new THREE.PointLight(PALETTE.colonyLantern, 2.2, 16, 1.5);
    campLight.position.set(0, 3.6, 0.4);
    camp.add(campLight);

    scene.add(camp);
    return camp;
  }

  function buildRaiderOutpost() {
    const camp = new THREE.Group();
    const cx = RAIDER_CAMP_POS.x;
    const cz = RAIDER_CAMP_POS.z;
    camp.position.set(cx, getTerrainHeight(cx, cz), cz);

    const woodMat = new THREE.MeshStandardMaterial({
      color: PALETTE.raiderWood,
      roughness: 0.92,
      flatShading: true,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: PALETTE.raiderBanner,
      emissive: 0x5c1409,
      emissiveIntensity: 0.45,
      roughness: 0.7,
      flatShading: true,
    });

    // Spiked palisade ring
    const spikeCount = 10;
    for (let i = 0; i < spikeCount; i++) {
      const a = (i / spikeCount) * Math.PI * 2;
      if (Math.abs(a - Math.PI) < 0.45) continue; // Entrance gap
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.4, 5), woodMat);
      spike.position.set(Math.cos(a) * 5.8, 1.5, Math.sin(a) * 5.8);
      spike.rotation.z = Math.cos(a) * -0.18;
      spike.rotation.x = Math.sin(a) * 0.18;
      spike.castShadow = true;
      camp.add(spike);
    }

    // Ancient watchtower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.35, 5.2, 5), woodMat);
    tower.position.set(2.8, 2.5, -2.5);
    tower.castShadow = true;
    camp.add(tower);
    addCircleCollider(cx + 2.8, cz - 2.5, 1.4, 'static');

    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 4), bannerMat);
    flag.position.set(2.8, 5.5, -2.5);
    camp.add(flag);

    // Artifact / Rare DNA Chest in the center
    const chestGroup = new THREE.Group();
    const chestBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 1.0), woodMat);
    chestBase.position.y = 0.42;
    chestBase.castShadow = true;
    chestGroup.add(chestBase);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: PALETTE.artifactGlow,
      emissive: PALETTE.artifactGlow,
      emissiveIntensity: 0.9,
      flatShading: true,
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMat);
    core.position.y = 1.25;
    chestGroup.add(core);

    camp.add(chestGroup);
    scene.add(camp);

    return {
      camp,
      group: chestGroup,
      core,
      worldPos: new THREE.Vector3(cx, getTerrainHeight(cx, cz), cz),
      active: true,
      respawnTimer: 0,
    };
  }

  function buildCyberOutpost() {
    const outpost = new THREE.Group();
    const ox = CYBER_OUTPOST_POS.x;
    const oz = CYBER_OUTPOST_POS.z;
    outpost.position.set(ox, getTerrainHeight(ox, oz), oz);

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x5c6670,
      metalness: 0.72,
      roughness: 0.3,
      flatShading: true,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x76c7c0,
      emissive: 0x76c7c0,
      emissiveIntensity: 0.85,
      flatShading: true,
    });

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.5, 7.5, 6), metalMat);
    spire.position.y = 3.6;
    spire.castShadow = true;
    outpost.add(spire);
    addCircleCollider(ox, oz, 1.6, 'static');

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), coreMat);
    beacon.position.y = 8.2;
    outpost.add(beacon);

    scene.add(outpost);
    return outpost;
  }

  function createMerchantMesh() {
    const group = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({
      color: PALETTE.colonyTent,
      roughness: 0.8,
      flatShading: true,
    });
    const packMat = new THREE.MeshStandardMaterial({
      color: PALETTE.colonyLantern,
      emissive: PALETTE.colonyLantern,
      emissiveIntensity: 0.35,
      flatShading: true,
    });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.6, 4, 6), robeMat);
    body.position.y = 0.82;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), robeMat);
    head.position.set(0, 1.48, 0.12);
    head.castShadow = true;
    group.add(head);

    const pack = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), packMat);
    pack.position.set(0, 0.95, -0.42);
    pack.castShadow = true;
    group.add(pack);

    return {
      group,
      flashMaterials: [
        { mat: robeMat, baseEmissive: 0x000000, baseIntensity: 0 },
        { mat: packMat, baseEmissive: PALETTE.colonyLantern, baseIntensity: 0.35 },
      ],
    };
  }

  function createRaiderMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: PALETTE.raiderBanner,
      roughness: 0.68,
      flatShading: true,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: PALETTE.raiderWood,
      roughness: 0.85,
      flatShading: true,
    });

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), bodyMat);
    torso.scale.set(1.1, 1.25, 1.0);
    torso.position.y = 1.0;
    torso.castShadow = true;
    group.add(torso);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.6, 4), armorMat);
      horn.position.set(side * 0.34, 1.65, 0.18);
      horn.rotation.z = -side * 0.35;
      horn.castShadow = true;
      group.add(horn);
    }

    return {
      group,
      flashMaterials: [
        { mat: bodyMat, baseEmissive: 0x000000, baseIntensity: 0 },
        { mat: armorMat, baseEmissive: 0x000000, baseIntensity: 0 },
      ],
    };
  }

  function createAlphaBossMesh() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: PALETTE.alphaBody,
      roughness: 0.7,
      flatShading: true,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: PALETTE.alphaArmor,
      roughness: 0.82,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: PALETTE.alphaEye,
      emissive: PALETTE.alphaEye,
      emissiveIntensity: 0.95,
      flatShading: true,
    });

    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), bodyMat);
    torso.scale.set(1.15, 0.95, 1.45);
    torso.position.y = 1.65;
    torso.castShadow = true;
    torso.receiveShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 5), armorMat);
    head.rotation.x = Math.PI / 2 + 0.15;
    head.position.set(0, 1.85, 1.85);
    head.castShadow = true;
    group.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), eyeMat);
      eye.position.set(side * 0.45, 2.05, 1.65);
      group.add(eye);
    }

    for (let i = 0; i < 4; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 4), armorMat);
      spine.position.set(0, 2.65 - i * 0.1, 0.7 - i * 0.68);
      spine.rotation.x = -0.35;
      spine.castShadow = true;
      group.add(spine);
    }

    return {
      group,
      flashMaterials: [
        { mat: bodyMat, baseEmissive: 0x000000, baseIntensity: 0 },
        { mat: armorMat, baseEmissive: 0x000000, baseIntensity: 0 },
      ],
    };
  }

  const merchantCampGroup = buildMerchantOutpost();
  const artifactChest = buildRaiderOutpost();
  const cyberOutpostGroup = buildCyberOutpost();

  const tmpDir = new THREE.Vector3();
  const activeBeams = [];
  const broodDrones = [];
  const squad = [];
  let lastCombatTarget = null;

  // Spawn Merchant NPCs, Raider Guards, and 1 Alpha Mini-Boss into enemies list
  for (let i = 0; i < 2; i++) {
    const { group, flashMaterials } = createMerchantMesh();
    const ox = MERCHANT_CAMP_POS.x + (i === 0 ? -2.2 : 2.2);
    const oz = MERCHANT_CAMP_POS.z + 1.8;
    group.position.set(ox, getTerrainHeight(ox, oz), oz);
    scene.add(group);
    enemies.push({
      kind: 'merchant',
      faction: 'merchant',
      maxHp: 60,
      hp: 60,
      patrolSpeed: 1.5,
      chaseSpeed: 6.2,
      detectRadius: 16,
      hitRadius: 1.4,
      damage: 14,
      loot: [
        { type: 'basic', amount: 5, heal: 0 },
        { type: 'chitin', amount: 4, heal: 0 },
        { type: 'predator', amount: 4, heal: 0 },
      ],
      respawnDelay: 18,
      homePos: new THREE.Vector2(ox, oz),
      group,
      flashMaterials,
      active: true,
      respawnTimer: 0,
      flashTimer: 0,
      hitInvulnTimer: 0,
      attackCooldown: 0,
      knockbackVel: new THREE.Vector3(),
      waypoint: new THREE.Vector2(ox, oz),
      animPhase: rng() * Math.PI * 2,
    });
  }

  for (let i = 0; i < 3; i++) {
    const { group, flashMaterials } = createRaiderMesh();
    const a = (i / 3) * Math.PI * 2;
    const rx = RAIDER_CAMP_POS.x + Math.cos(a) * 3.5;
    const rz = RAIDER_CAMP_POS.z + Math.sin(a) * 3.5;
    group.position.set(rx, getTerrainHeight(rx, rz), rz);
    scene.add(group);
    enemies.push({
      kind: 'raider',
      faction: 'raider',
      maxHp: 85,
      hp: 85,
      patrolSpeed: 3.0,
      chaseSpeed: 7.4,
      detectRadius: 19,
      hitRadius: 1.65,
      damage: 20,
      loot: [
        { type: 'chitin', amount: 3, heal: 0 },
        { type: 'predator', amount: 3, heal: 0 },
      ],
      respawnDelay: 18,
      homePos: new THREE.Vector2(RAIDER_CAMP_POS.x, RAIDER_CAMP_POS.z),
      group,
      flashMaterials,
      active: true,
      respawnTimer: 0,
      flashTimer: 0,
      hitInvulnTimer: 0,
      attackCooldown: 0,
      knockbackVel: new THREE.Vector3(),
      waypoint: new THREE.Vector2(rx, rz),
      animPhase: rng() * Math.PI * 2,
    });
  }

  // 1 Alpha Mini-Boss roaming far outer danger zone
  {
    const { group, flashMaterials } = createAlphaBossMesh();
    const bx = -45;
    const bz = 190;
    group.position.set(bx, getTerrainHeight(bx, bz), bz);
    scene.add(group);
    enemies.push({
      kind: 'boss',
      faction: 'boss',
      maxHp: 220,
      hp: 220,
      patrolSpeed: 3.4,
      chaseSpeed: 6.4,
      detectRadius: 24,
      hitRadius: 2.5,
      damage: 26,
      loot: [
        { type: 'basic', amount: 8, heal: 50 },
        { type: 'chitin', amount: 6, heal: 0 },
        { type: 'predator', amount: 8, heal: 0 },
      ],
      respawnDelay: 35,
      group,
      flashMaterials,
      active: true,
      respawnTimer: 0,
      flashTimer: 0,
      hitInvulnTimer: 0,
      attackCooldown: 0,
      knockbackVel: new THREE.Vector3(),
      waypoint: new THREE.Vector2(90, -140),
      animPhase: 0,
    });
  }

  let reputationCallback = null;
  let discoverCallback = null;
  let sfxCallback = null;
  let tierMultiplier = 1;
  let speciesCatalog = generatePlanetSpecies(
    GALAXY_PLANETS[0].seed,
    GALAXY_PLANETS[0].palette,
    28
  );

  let activePlanetCiv = 'wild';

  function isInsideSettlement(x, z) {
    if (activePlanetCiv === 'tribal') {
      for (const v of TRIBAL_VILLAGES) {
        if (Math.hypot(x - v.x, z - v.z) < 22) return true;
      }
    } else if (activePlanetCiv === 'raider') {
      if (Math.hypot(x - RAIDER_CITY_CENTER.x, z - RAIDER_CITY_CENTER.z) < 38) return true;
    } else if (activePlanetCiv === 'cyber') {
      if (Math.hypot(x - CYBER_CITY_CENTER.x, z - CYBER_CITY_CENTER.z) < 42) return true;
    }
    return false;
  }

  function pickProceduralSpawnNear(centerPos) {
    const cx = centerPos ? centerPos.x : 0;
    const cz = centerPos ? centerPos.z : 0;
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = rng() * Math.PI * 2;
      const dist = 24 + rng() * 34;
      let x = cx + Math.cos(angle) * dist;
      let z = cz + Math.sin(angle) * dist;
      const r = Math.hypot(x, z);
      if (r > ARENA_SPAWN_RADIUS + 4) {
        const s = (ARENA_SPAWN_RADIUS + 4) / r;
        x *= s;
        z *= s;
      }
      if (!isPositionBlocked(x, z, 1.8) && !isInsideSettlement(x, z)) return { x, z };
    }
    return { x: cx + 22, z: cz + 22 };
  }

  function pickSpeciesForZone(x, z) {
    const distFromOrigin = Math.hypot(x, z);
    if (distFromOrigin < SAFE_ZONE_RADIUS) {
      const safeOnly = speciesCatalog.filter(
        (s) => s.aiTrait === 'passive' || s.aiTrait === 'timid'
      );
      if (safeOnly.length > 0) return safeOnly[Math.floor(rng() * safeOnly.length)];
    } else if (distFromOrigin >= MID_ZONE_RADIUS) {
      const dangerList = speciesCatalog.filter(
        (s) => s.aiTrait === 'aggressive' || s.aiTrait === 'intelligent' || s.aiTrait === 'territorial'
      );
      if (dangerList.length > 0 && rng() < 0.7) {
        return dangerList[Math.floor(rng() * dangerList.length)];
      }
    }
    return speciesCatalog[Math.floor(rng() * speciesCatalog.length)];
  }

  function assignProceduralSpecies(enemy, species, nearPos) {
    if (enemy.group) {
      scene.remove(enemy.group);
    }
    const { x, z } = pickProceduralSpawnNear(nearPos);
    const zonedSpecies = pickSpeciesForZone(x, z) || species;
    const { group, flashMaterials } = buildSpeciesMesh(zonedSpecies);
    group.position.set(x, getTerrainHeight(x, z), z);
    scene.add(group);

    enemy.species = zonedSpecies;
    enemy.group = group;
    enemy.flashMaterials = flashMaterials;
    enemy.aiTrait = zonedSpecies.aiTrait;
    enemy.baseMaxHp = zonedSpecies.maxHp;
    enemy.baseDamage = zonedSpecies.damage;
    enemy.maxHp = Math.round(zonedSpecies.maxHp * tierMultiplier);
    enemy.hp = enemy.maxHp;
    enemy.damage = Math.round(zonedSpecies.damage * tierMultiplier);
    enemy.patrolSpeed = zonedSpecies.speed * 0.52;
    enemy.chaseSpeed = zonedSpecies.speed;
    enemy.detectRadius = zonedSpecies.aiTrait === 'territorial' ? 11 : 18;
    enemy.hitRadius = 1.35 * zonedSpecies.sizeScale;
    enemy.dnaType = zonedSpecies.signatureDna.dnaType;
    enemy.dnaAmount = zonedSpecies.signatureDna.amount;
    enemy.territoryPos = new THREE.Vector2(x, z);
    enemy.waypoint.set(x + (rng() - 0.5) * 14, z + (rng() - 0.5) * 14);
    enemy.knockbackVel.set(0, 0, 0);
    enemy.flashTimer = 0;
    enemy.hitInvulnTimer = 0;
    enemy.attackCooldown = 0;
    enemy.active = true;
  }

  // Spawn 14 dynamic procedural species slots
  for (let i = 0; i < 14; i++) {
    const species = speciesCatalog[Math.floor(rng() * speciesCatalog.length)];
    const slot = {
      kind: 'procedural',
      faction: 'wild',
      respawnDelay: 6,
      group: null,
      flashMaterials: [],
      knockbackVel: new THREE.Vector3(),
      waypoint: new THREE.Vector2(),
      animPhase: rng() * Math.PI * 2,
      respawnTimer: 0,
    };
    assignProceduralSpecies(slot, species, null);
    enemies.push(slot);
  }

  // Planet Leader & 2 Guard slots
  const leaderMeshInfo = createAlphaBossMesh();
  leaderMeshInfo.group.scale.setScalar(0.85);
  scene.add(leaderMeshInfo.group);

  const planetLeader = {
    kind: 'planet_leader',
    faction: 'leader',
    leaderName: 'Apex Alpha',
    military: 60,
    pride: 80,
    intelligence: 40,
    provoked: false,
    conquered: false,
    maxHp: 180,
    baseMaxHp: 180,
    hp: 180,
    patrolSpeed: 2.2,
    chaseSpeed: 6.8,
    detectRadius: 22,
    hitRadius: 2.2,
    damage: 22,
    baseDamage: 22,
    loot: [
      { type: 'basic', amount: 8, heal: 40 },
      { type: 'chitin', amount: 6, heal: 0 },
      { type: 'predator', amount: 8, heal: 0 },
    ],
    respawnDelay: 999999,
    homePos: new THREE.Vector2(LEADER_SANCTUM_POS.x, LEADER_SANCTUM_POS.z),
    group: leaderMeshInfo.group,
    flashMaterials: leaderMeshInfo.flashMaterials,
    active: true,
    respawnTimer: 0,
    flashTimer: 0,
    hitInvulnTimer: 0,
    attackCooldown: 0,
    knockbackVel: new THREE.Vector3(),
    waypoint: new THREE.Vector2(LEADER_SANCTUM_POS.x, LEADER_SANCTUM_POS.z),
    animPhase: 0,
  };
  enemies.push(planetLeader);

  const leaderGuards = [];
  for (let i = 0; i < 2; i++) {
    const gInfo = createRaiderMesh();
    scene.add(gInfo.group);
    const guard = {
      kind: 'leader_guard',
      faction: 'leader_guard',
      maxHp: 75,
      baseMaxHp: 75,
      hp: 75,
      patrolSpeed: 2.5,
      chaseSpeed: 7.2,
      detectRadius: 20,
      hitRadius: 1.55,
      damage: 16,
      baseDamage: 16,
      loot: [
        { type: 'chitin', amount: 2, heal: 0 },
        { type: 'predator', amount: 2, heal: 0 },
      ],
      respawnDelay: 999999,
      homePos: new THREE.Vector2(
        LEADER_SANCTUM_POS.x + (i === 0 ? -3.4 : 3.4),
        LEADER_SANCTUM_POS.z - 2.0
      ),
      group: gInfo.group,
      flashMaterials: gInfo.flashMaterials,
      active: false,
      respawnTimer: 0,
      flashTimer: 0,
      hitInvulnTimer: 0,
      attackCooldown: 0,
      knockbackVel: new THREE.Vector3(),
      waypoint: new THREE.Vector2(LEADER_SANCTUM_POS.x, LEADER_SANCTUM_POS.z),
      animPhase: i,
    };
    leaderGuards.push(guard);
    enemies.push(guard);
  }

  const civCitizens = [];
  for (let i = 0; i < 6; i++) {
    const cInfo = buildRaceHumanoidMesh('elf', 1.0);
    cInfo.group.visible = false;
    scene.add(cInfo.group);
    const citizen = {
      kind: 'citizen',
      faction: 'merchant',
      aiTrait: 'passive',
      maxHp: 65,
      baseMaxHp: 65,
      hp: 65,
      patrolSpeed: 2.2,
      chaseSpeed: 6.0,
      detectRadius: 16,
      hitRadius: 1.3,
      damage: 14,
      baseDamage: 14,
      loot: [
        { type: 'basic', amount: 4, heal: 0 },
        { type: 'chitin', amount: 3, heal: 0 },
      ],
      respawnDelay: 20,
      homePos: new THREE.Vector2(0, 0),
      group: cInfo.group,
      flashMaterials: cInfo.flashMaterials,
      active: false,
      respawnTimer: 0,
      flashTimer: 0,
      hitInvulnTimer: 0,
      attackCooldown: 0,
      knockbackVel: new THREE.Vector3(),
      waypoint: new THREE.Vector2(0, 0),
      animPhase: i * 1.1,
    };
    civCitizens.push(citizen);
    enemies.push(citizen);
  }

  function buildSpecialLeaderMesh(civ, raceId) {
    const info = buildRaceHumanoidMesh(raceId, 1.95);
    const g = info.group;
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd9b84a,
      emissive: 0x6b5314,
      emissiveIntensity: 0.4,
      flatShading: true,
    });
    const weaponMat = new THREE.MeshStandardMaterial({
      color: 0x4a4240,
      metalness: 0.65,
      roughness: 0.35,
      flatShading: true,
    });

    if (civ === 'tribal') {
      // Bone/feather crown + dorsal totem + giant warclub
      for (let i = -2; i <= 2; i++) {
        const feather = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), goldMat);
        feather.position.set(i * 0.12, 2.02, -0.05);
        feather.rotation.z = -i * 0.2;
        g.add(feather);
      }
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.06, 1.4, 5), weaponMat);
      club.position.set(0.65, 1.15, 0.35);
      club.rotation.x = 0.65;
      g.add(club);
    } else if (civ === 'raider') {
      // Heavy asymmetric shoulder pauldrons + massive cleaver
      const pauldronL = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), weaponMat);
      pauldronL.position.set(-0.52, 1.42, 0);
      g.add(pauldronL);
      const pauldronR = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 4), goldMat);
      pauldronR.position.set(0.54, 1.48, 0);
      g.add(pauldronR);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 0.34), weaponMat);
      blade.position.set(0.68, 1.15, 0.45);
      blade.rotation.x = 0.7;
      g.add(blade);
    } else {
      // Cyber: Glowing energy halo + dual shoulder laser emitters
      const haloMat = new THREE.MeshStandardMaterial({
        color: 0x76c7c0,
        emissive: 0x76c7c0,
        emissiveIntensity: 0.95,
        flatShading: true,
      });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 5, 12), haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 2.15;
      g.add(halo);
      for (const side of [-1, 1]) {
        const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.48), haloMat);
        emitter.position.set(side * 0.52, 1.45, 0.18);
        g.add(emitter);
      }
    }

    return info;
  }

  function setPlanet(planet, planetStatus = null) {
    activePlanetCiv = planet.civilization;
    const showMerchant = planet.civilization === 'tribal' || planet.civilization === 'cyber';
    const showRaider = planet.civilization === 'raider' || planet.civilization === 'cyber';
    const showCyber = planet.civilization === 'cyber';

    merchantCampGroup.visible = showMerchant;
    artifactChest.camp.visible = showRaider;
    artifactChest.active = showRaider;
    cyberOutpostGroup.visible = showCyber;

    speciesCatalog = generatePlanetSpecies(planet.seed, planet.palette, 28);
    tierMultiplier = 1 + (planet.danger - 1) * 0.35;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.kind === 'procedural') {
        const sp = speciesCatalog[Math.floor(rng() * speciesCatalog.length)];
        assignProceduralSpecies(e, sp, null);
      } else if (e.faction === 'merchant') {
        e.active = showMerchant;
        e.group.visible = showMerchant;
      } else if (e.faction === 'raider') {
        e.active = showRaider;
        e.group.visible = showRaider;
      }
      if (!e.baseMaxHp) {
        e.baseMaxHp = e.maxHp;
        e.baseDamage = e.damage;
      }
      e.maxHp = Math.round(e.baseMaxHp * tierMultiplier);
      e.hp = e.maxHp;
      e.damage = Math.round(e.baseDamage * tierMultiplier);
    }

    // Configure Planet Leader & Guards (race-adapted for civilized planets)
    const alreadyOwned =
      typeof planetStatus === 'string' &&
      (planetStatus.startsWith('Dikuasai') || planetStatus.startsWith('Sekutu'));

    const isWild = planet.civilization === 'wild';

    // Swap leader mesh to match dominantRace on civilized planets, or Alpha Boss on wild planets
    scene.remove(planetLeader.group);
    const leaderVisual =
      !isWild && planet.dominantRace
        ? buildSpecialLeaderMesh(planet.civilization, planet.dominantRace)
        : createAlphaBossMesh();
    if (isWild) leaderVisual.group.scale.setScalar(0.85);
    scene.add(leaderVisual.group);
    planetLeader.group = leaderVisual.group;
    planetLeader.flashMaterials = leaderVisual.flashMaterials;
    planetLeader.civ = planet.civilization;
    planetLeader.skillCooldown = 2.5;
    planetLeader.hoverCooldown = 5.0;
    planetLeader.hoverTimer = 0;

    const leaderSpot = getLeaderAnchor(planet);
    planetLeader.homePos.set(leaderSpot.x, leaderSpot.z);
    planetLeader.waypoint.set(leaderSpot.x, leaderSpot.z);

    planetLeader.leaderName = isWild
      ? `Apex Alpha ${planet.name}`
      : planet.civilization === 'tribal'
        ? `Chief ${planet.name}`
        : planet.civilization === 'raider'
          ? `Warlord ${planet.name}`
          : `Council ${planet.name}`;
    planetLeader.military = (isWild ? 40 : 45) + planet.danger * 18;
    planetLeader.pride = isWild ? 90 : planet.civilization === 'raider' ? 85 : 55;
    planetLeader.intelligence =
      planet.civilization === 'cyber' ? 85 : isWild ? 25 : 50;
    planetLeader.baseMaxHp = 130 + planet.danger * 35;
    planetLeader.maxHp = planetLeader.baseMaxHp;
    planetLeader.hp = planetLeader.maxHp;
    planetLeader.provoked = false;
    planetLeader.conquered = alreadyOwned;
    planetLeader.active = true;
    planetLeader.group.visible = true;
    planetLeader.group.position.set(
      leaderSpot.x,
      getTerrainHeight(leaderSpot.x, leaderSpot.z),
      leaderSpot.z
    );

    for (let i = 0; i < leaderGuards.length; i++) {
      const g = leaderGuards[i];
      if (!isWild && planet.dominantRace) {
        scene.remove(g.group);
        const gVisual = buildRaceHumanoidMesh(planet.dominantRace, 1.05);
        scene.add(gVisual.group);
        g.group = gVisual.group;
        g.flashMaterials = gVisual.flashMaterials;
      }
      const gx = leaderSpot.x + (i === 0 ? -4.2 : 4.2);
      const gz = leaderSpot.z - 2.2;
      g.homePos.set(gx, gz);
      g.waypoint.set(gx, gz);
      g.active = !isWild && !alreadyOwned;
      g.group.visible = g.active;
      g.hp = Math.round(g.baseMaxHp * tierMultiplier);
      g.maxHp = g.hp;
      g.group.position.set(gx, getTerrainHeight(gx, gz), gz);
    }

    // Populate Tribal villages, Raider city, or Cyber city with dominantRace humanoids
    for (let i = 0; i < civCitizens.length; i++) {
      const c = civCitizens[i];
      if (isWild || !planet.dominantRace) {
        c.active = false;
        c.group.visible = false;
        continue;
      }

      scene.remove(c.group);
      const cVisual = buildRaceHumanoidMesh(planet.dominantRace, 1.0);
      scene.add(cVisual.group);
      c.group = cVisual.group;
      c.flashMaterials = cVisual.flashMaterials;
      c.active = true;
      c.group.visible = true;
      c.faction = planet.civilization === 'raider' ? 'raider' : 'merchant';
      c.aiTrait = planet.civilization === 'raider' ? 'territorial' : 'passive';

      let hx = 0;
      let hz = 0;
      if (planet.civilization === 'tribal') {
        const v = TRIBAL_VILLAGES[i % TRIBAL_VILLAGES.length];
        hx = v.x + (i % 2 === 0 ? -5.5 : 5.5);
        hz = v.z + (i % 2 === 0 ? 4.5 : -4.5);
      } else if (planet.civilization === 'raider') {
        const angle = (i / civCitizens.length) * Math.PI * 2;
        hx = RAIDER_CITY_CENTER.x + Math.cos(angle) * 10;
        hz = RAIDER_CITY_CENTER.z + Math.sin(angle) * 10;
      } else {
        const angle = (i / civCitizens.length) * Math.PI * 2;
        hx = CYBER_CITY_CENTER.x + Math.cos(angle) * 12;
        hz = CYBER_CITY_CENTER.z + Math.sin(angle) * 12;
      }

      c.homePos.set(hx, hz);
      c.waypoint.set(hx, hz);
      c.hp = Math.round(c.baseMaxHp * tierMultiplier);
      c.maxHp = c.hp;
      c.group.position.set(hx, getTerrainHeight(hx, hz), hz);
    }

    // Bring squad followers with the player to the new planet
    for (let i = 0; i < squad.length; i++) {
      const angle = Math.PI + (i - (squad.length - 1) * 0.5) * 0.6;
      const sx = Math.sin(angle) * 3.5;
      const sz = Math.cos(angle) * 3.5;
      squad[i].group.position.set(sx, getTerrainHeight(sx, sz), sz);
    }
  }

  function setTierMultiplier(mult) {
    tierMultiplier = mult;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.baseMaxHp) {
        e.baseMaxHp = e.maxHp;
        e.baseDamage = e.damage;
      }
      e.maxHp = Math.round(e.baseMaxHp * tierMultiplier);
      e.hp = e.maxHp;
      e.damage = Math.round(e.baseDamage * tierMultiplier);
      e.active = true;
      e.group.visible = true;
      e.respawnTimer = 0;
    }
  }

  function damageEnemy(enemy, damage, knockDir, knockForce, onCollectDna) {
    if (!enemy.active) return false;
    enemy.hp -= damage;
    enemy.hitInvulnTimer = 0.32;
    enemy.flashTimer = 0.14;
    enemy.knockbackVel.copy(knockDir).multiplyScalar(knockForce);

    if (enemy.faction === 'merchant' && reputationCallback) {
      reputationCallback('attack_merchant');
    }
    if (
      (enemy.faction === 'leader' || enemy.faction === 'leader_guard') &&
      !planetLeader.conquered
    ) {
      planetLeader.provoked = true;
    }

    if (enemy.hp <= 0) {
      enemy.active = false;
      enemy.group.visible = false;
      enemy.respawnTimer = enemy.respawnDelay;
      if (sfxCallback) sfxCallback('kill');
      const dnaScale = tierMultiplier > 1 ? Math.ceil(tierMultiplier) : 1;
      if (onCollectDna) {
        if (enemy.loot) {
          for (let l = 0; l < enemy.loot.length; l++) {
            const item = enemy.loot[l];
            onCollectDna({
              type: item.type,
              amount: item.amount * dnaScale,
              heal: item.heal,
            });
          }
        } else {
          onCollectDna({
            type: enemy.dnaType,
            amount: enemy.dnaAmount * dnaScale,
            heal: 0,
          });
        }
      }
      if (enemy.kind === 'procedural' && discoverCallback && enemy.species) {
        discoverCallback(enemy.species);
      }
      if (reputationCallback) {
        if (enemy.faction === 'raider') reputationCallback('kill_raider');
        else if (enemy.faction === 'boss') reputationCallback('kill_boss');
        else if (enemy.faction === 'leader') {
          planetLeader.conquered = true;
          planetLeader.provoked = false;
          for (let g = 0; g < leaderGuards.length; g++) {
            leaderGuards[g].active = false;
            leaderGuards[g].group.visible = false;
          }
          reputationCallback('conquer_leader_force');
        }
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

  function getEnemyDisplayName(enemy) {
    if (enemy.species) return enemy.species.name;
    if (enemy.faction === 'merchant') return 'Pedagang Koloni';
    if (enemy.faction === 'raider') return 'Raider Pemburu';
    if (enemy.faction === 'boss') return 'Alpha Leviathan';
    if (enemy.kind === 'chitin') return 'Kutu Kitin';
    if (enemy.kind === 'predator') return 'Pelari Predator';
    return 'Makhluk Liar';
  }

  function getNearestInteractable(pos) {
    if (!pos) return null;
    let best = null;
    let bestDist = 7.0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active || e.faction === 'boss') continue;
      const d = Math.hypot(pos.x - e.group.position.x, pos.z - e.group.position.z);
      if (d >= bestDist) continue;

      const isWounded = e.hp < e.maxHp * 0.25;
      const isNonFierce =
        e.faction === 'merchant' ||
        e.aiTrait === 'passive' ||
        e.aiTrait === 'timid' ||
        e.aiTrait === 'intelligent';

      if (isWounded || isNonFierce) {
        bestDist = d;
        best = {
          enemy: e,
          name: getEnemyDisplayName(e),
          isWounded,
          isFierce: e.faction === 'raider' || e.aiTrait === 'aggressive' || e.kind === 'predator',
          isMerchant: e.faction === 'merchant',
          hp: e.hp,
          maxHp: e.maxHp,
        };
      }
    }
    return best;
  }

  function recruitEnemy(enemy) {
    if (!enemy || !enemy.active || squad.length >= 6) return false;

    // Remove from enemies list or mark inactive and clone/move group to squad
    const idx = enemies.indexOf(enemy);
    if (idx !== -1) {
      enemies.splice(idx, 1);
    }

    // Add subtle green-gold ally ring under follower
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 12),
      new THREE.MeshBasicMaterial({
        color: 0xa8c454,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    enemy.group.add(ring);

    squad.push({
      group: enemy.group,
      name: getEnemyDisplayName(enemy),
      power: Math.max(8, Math.round(enemy.damage || 10)),
      speed: Math.max(7.5, enemy.chaseSpeed || 7.5),
      attackCooldown: 0,
      phase: rng() * Math.PI * 2,
    });
    return true;
  }

  function getSquadStats() {
    let totalPower = 0;
    for (let i = 0; i < squad.length; i++) {
      totalPower += squad[i].power;
    }
    return { count: squad.length, totalPower };
  }

  function isNearMerchantCamp(pos) {
    if (!pos) return false;
    return Math.hypot(pos.x - MERCHANT_CAMP_POS.x, pos.z - MERCHANT_CAMP_POS.z) < 8.5;
  }

  function getNearbyLeader(pos) {
    if (!pos || !planetLeader.active || planetLeader.conquered) return null;
    const d = Math.hypot(
      pos.x - planetLeader.group.position.x,
      pos.z - planetLeader.group.position.z
    );
    return d < 8.5 ? planetLeader : null;
  }

  function provokeLeader() {
    if (!planetLeader.conquered) {
      planetLeader.provoked = true;
    }
  }

  function pacifyLeader() {
    planetLeader.provoked = false;
    planetLeader.conquered = true;
    for (let g = 0; g < leaderGuards.length; g++) {
      leaderGuards[g].provoked = false;
    }
  }

  function getRadarTargets(playerPos) {
    const targets = [
      { id: 'warp', label: 'W', name: 'WARP', color: '#76c7c0', x: WARP_GATE_POS.x, z: WARP_GATE_POS.z },
    ];
    if (planetLeader.active && !planetLeader.conquered) {
      targets.push({
        id: 'leader',
        label: 'P',
        name: 'PEMIMPIN',
        color: '#e84a27',
        x: planetLeader.group.position.x,
        z: planetLeader.group.position.z,
      });
    }
    // Nearest active civilization outpost
    const outposts = [];
    if (merchantCampGroup.visible) {
      outposts.push({ id: 'outpost', label: 'K', name: 'KOLONI', color: '#d9b84a', x: MERCHANT_CAMP_POS.x, z: MERCHANT_CAMP_POS.z });
    }
    if (artifactChest.camp.visible) {
      outposts.push({ id: 'outpost', label: 'R', name: 'RAIDER', color: '#d45d3b', x: RAIDER_CAMP_POS.x, z: RAIDER_CAMP_POS.z });
    }
    if (cyberOutpostGroup.visible) {
      outposts.push({ id: 'outpost', label: 'C', name: 'SIBER', color: '#a8c454', x: CYBER_OUTPOST_POS.x, z: CYBER_OUTPOST_POS.z });
    }
    if (outposts.length > 0 && playerPos) {
      outposts.sort(
        (a, b) =>
          Math.hypot(a.x - playerPos.x, a.z - playerPos.z) -
          Math.hypot(b.x - playerPos.x, b.z - playerPos.z)
      );
      targets.push(outposts[0]);
    }
    return targets;
  }

  return {
    triggerPlasmaBeam,
    summonBrood,
    isNearMerchantCamp,
    getNearestInteractable,
    getNearbyLeader,
    provokeLeader,
    pacifyLeader,
    recruitEnemy,
    getSquadStats,
    getRadarTargets,
    setTierMultiplier,
    setPlanet,
    getSpeciesCatalog: () => speciesCatalog,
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
        isOutlaw,
        onCollectDna,
        onPlayerHit,
        onPlayerHitEnemy,
        onReputationEvent,
        onDiscoverSpecies,
        onSfx,
      } = playerContext;
      reputationCallback = onReputationEvent || null;
      discoverCallback = onDiscoverSpecies || null;
      sfxCallback = onSfx || null;

      // 0. Update Raider Artifact / Rare DNA Chest
      if (!artifactChest.active) {
        artifactChest.respawnTimer -= delta;
        if (artifactChest.respawnTimer <= 0) {
          artifactChest.active = true;
          artifactChest.group.visible = true;
        }
      } else {
        artifactChest.core.rotation.y += delta * 2.0;
        artifactChest.core.position.y = 1.25 + Math.sin(elapsed * 3.0) * 0.12;
        const chestDist = Math.hypot(
          playerPos.x - artifactChest.worldPos.x,
          playerPos.z - artifactChest.worldPos.z
        );
        if (chestDist < 2.4) {
          artifactChest.active = false;
          artifactChest.group.visible = false;
          artifactChest.respawnTimer = 25;
          onCollectDna({ type: 'basic', amount: 5, heal: 20 });
          onCollectDna({ type: 'chitin', amount: 4, heal: 0 });
          onCollectDna({ type: 'predator', amount: 5, heal: 0 });
          if (reputationCallback) reputationCallback('loot_artifact');
        }
      }

      // Update Squad Followers (follow player & attack enemies player fights)
      for (let i = 0; i < squad.length; i++) {
        const ally = squad[i];
        if (ally.attackCooldown > 0) ally.attackCooldown -= delta;

        // Pick target: lastCombatTarget if active, else nearest hostile within 14 units of player
        let target = lastCombatTarget && lastCombatTarget.active ? lastCombatTarget : null;
        if (!target) {
          let bestD = 14;
          for (let e = 0; e < enemies.length; e++) {
            const en = enemies[e];
            if (!en.active || en.faction === 'merchant') continue;
            const d = Math.hypot(
              en.group.position.x - playerPos.x,
              en.group.position.z - playerPos.z
            );
            if (d < bestD) {
              bestD = d;
              target = en;
            }
          }
        }

        const apos = ally.group.position;
        if (target) {
          const dx = target.group.position.x - apos.x;
          const dz = target.group.position.z - apos.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          apos.x += (dx / len) * ally.speed * delta;
          apos.z += (dz / len) * ally.speed * delta;
          apos.rotationY = Math.atan2(dx, dz);
          ally.group.rotation.y = apos.rotationY;

          if (len < target.hitRadius + 0.85 && ally.attackCooldown <= 0) {
            ally.attackCooldown = 0.85;
            tmpDir.set(dx / len, 0, dz / len);
            damageEnemy(target, ally.power, tmpDir, 10, onCollectDna);
          }
        } else {
          // Follow in formation behind player
          const angle = Math.PI + (i - (squad.length - 1) * 0.5) * 0.55;
          const tx = playerPos.x + Math.sin(angle) * 3.2;
          const tz = playerPos.z + Math.cos(angle) * 3.2;
          const dx = tx - apos.x;
          const dz = tz - apos.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.6) {
            apos.x += (dx / d) * Math.min(ally.speed, d * 3) * delta;
            apos.z += (dz / d) * Math.min(ally.speed, d * 3) * delta;
            ally.group.rotation.y = Math.atan2(dx, dz);
          }
        }

        const squadGroundY = resolveCollision(apos, 0.75, 1.4);
        apos.y =
          squadGroundY +
          Math.abs(Math.sin(elapsed * 7 + ally.phase)) * 0.08;
      }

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
            if (enemy.kind === 'procedural') {
              const nextSp = speciesCatalog[Math.floor(rng() * speciesCatalog.length)];
              assignProceduralSpecies(enemy, nextSp, playerPos);
              continue;
            }
            if (enemy.homePos) {
              enemy.group.position.set(
                enemy.homePos.x,
                getTerrainHeight(enemy.homePos.x, enemy.homePos.y),
                enemy.homePos.y
              );
            } else {
              const { x, z } = pickSpawnPoint(rng, playerPos, 18);
              enemy.group.position.set(x, getTerrainHeight(x, z), z);
            }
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

        // Cyber Planet Leader active combat skills (Ranged Laser Beam + Aerial Hover)
        if (
          enemy.kind === 'planet_leader' &&
          enemy.civ === 'cyber' &&
          planetLeader.provoked &&
          !planetLeader.conquered
        ) {
          if (enemy.hoverTimer > 0) enemy.hoverTimer = Math.max(0, enemy.hoverTimer - delta);
          enemy.hoverCooldown -= delta;
          if (enemy.hoverCooldown <= 0) {
            enemy.hoverCooldown = 6.5;
            enemy.hoverTimer = 2.4;
          }

          enemy.skillCooldown -= delta;
          if (enemy.skillCooldown <= 0 && distToPlayer < 26 && distToPlayer > 0.1) {
            enemy.skillCooldown = 3.4;
            const range = 26;
            const beamGeo = new THREE.CylinderGeometry(0.18, 0.3, range, 6);
            beamGeo.rotateX(Math.PI / 2);
            const beamMat = new THREE.MeshBasicMaterial({
              color: 0xe84a27,
              transparent: true,
              opacity: 0.9,
            });
            const beamMesh = new THREE.Mesh(beamGeo, beamMat);
            const dirX = dx / distToPlayer;
            const dirZ = dz / distToPlayer;
            beamMesh.position.set(
              pos.x + dirX * range * 0.5,
              pos.y + 1.8,
              pos.z + dirZ * range * 0.5
            );
            beamMesh.rotation.y = Math.atan2(dirX, dirZ);
            scene.add(beamMesh);
            activeBeams.push({ mesh: beamMesh, mat: beamMat, life: 0.24 });
            if (sfxCallback) sfxCallback('laser');

            if (!isInvulnerable && distToPlayer < range) {
              tmpDir.set(dirX, 0, dirZ);
              onPlayerHit(Math.round(enemy.damage * 0.85), tmpDir);
            }
          }
        }

        // Dynamic despawn/respawn when procedural species is far from player
        if (enemy.kind === 'procedural' && distToPlayer > 78) {
          const nextSp = speciesCatalog[Math.floor(rng() * speciesCatalog.length)];
          assignProceduralSpecies(enemy, nextSp, playerPos);
          continue;
        }

        // AI steering: supports 5 procedural traits + merchant/raider/boss
        let moveX = 0;
        let moveZ = 0;
        let moveSpeed = enemy.patrolSpeed;
        const trait = enemy.aiTrait || 'aggressive';
        const isHostile =
          enemy.faction === 'merchant'
            ? Boolean(isOutlaw)
            : enemy.faction === 'leader' || enemy.faction === 'leader_guard'
              ? planetLeader.provoked && !planetLeader.conquered
              : trait !== 'passive' && trait !== 'timid';

        if (trait === 'timid' && distToPlayer < 14 && distToPlayer > 0.01) {
          // Flee away from player
          moveX = -dx / distToPlayer;
          moveZ = -dz / distToPlayer;
          moveSpeed = enemy.chaseSpeed * 1.1;
        } else if (
          trait === 'intelligent' &&
          distToPlayer < enemy.detectRadius &&
          distToPlayer > 0.01
        ) {
          if (enemy.hp < enemy.maxHp * 0.3) {
            moveX = -dx / distToPlayer;
            moveZ = -dz / distToPlayer;
            moveSpeed = enemy.chaseSpeed;
          } else {
            // Slight flank/strafe approach
            const nx = dx / distToPlayer;
            const nz = dz / distToPlayer;
            moveX = nx * 0.8 + -nz * 0.45;
            moveZ = nz * 0.8 + nx * 0.45;
            moveSpeed = enemy.chaseSpeed;
          }
        } else if (isHostile && distToPlayer < enemy.detectRadius && distToPlayer > 0.01) {
          moveX = dx / distToPlayer;
          moveZ = dz / distToPlayer;
          moveSpeed = enemy.chaseSpeed;
        } else if (enemy.homePos) {
          const hdx = enemy.homePos.x - pos.x;
          const hdz = enemy.homePos.y - pos.z;
          const hDist = Math.hypot(hdx, hdz);
          if (hDist > 2.5) {
            moveX = hdx / hDist;
            moveZ = hdz / hDist;
          }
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

        // Keep aggressive creatures out of the Safe Landing Zone (radius < 46)
        const rFromOrigin = Math.hypot(pos.x, pos.z);
        if (
          isHostile &&
          enemy.kind !== 'leader' &&
          enemy.kind !== 'leader_guard' &&
          rFromOrigin < SAFE_ZONE_RADIUS - 2 &&
          rFromOrigin > 0.01
        ) {
          const pushOut = (SAFE_ZONE_RADIUS - 2) / rFromOrigin;
          pos.x *= pushOut;
          pos.z *= pushOut;
        }

        // Keep within arena bounds
        const r = Math.hypot(pos.x, pos.z);
        if (r > ARENA_SPAWN_RADIUS + 12) {
          const clampScale = (ARENA_SPAWN_RADIUS + 12) / r;
          pos.x *= clampScale;
          pos.z *= clampScale;
        }

        const enemyGroundY = resolveCollision(
          pos,
          enemy.hitRadius ? enemy.hitRadius * 0.6 : 0.85,
          1.5
        );

        const hoverOffset =
          enemy.kind === 'planet_leader' && enemy.hoverTimer > 0 ? 3.0 : 0;
        pos.y =
          enemyGroundY +
          hoverOffset +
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

          lastCombatTarget = enemy;
          damageEnemy(enemy, attackDamage, tmpDir, 18, onCollectDna);
          if (onPlayerHitEnemy) {
            onPlayerHitEnemy(attackDamage);
          }
        } else if (
          isHostile &&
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
