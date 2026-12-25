import * as THREE from 'three';
import { getOrganicScaleTextures } from './textures.js';

export const ARCHETYPES = [
  'humanoid',
  'slime',
  'quadruped',
  'insectoid',
  'floater',
  'serpentine',
];

export const MATERIAL_TYPES = ['rough', 'slime', 'cyber', 'biolum'];
export const EXTRA_LIMBS = ['none', 'horns', 'spines', 'wings', 'tentacles'];
export const AI_TRAITS = ['passive', 'timid', 'territorial', 'aggressive', 'intelligent'];

export const HUMANOID_RACES = {
  elf: {
    id: 'elf',
    name: 'Silvan (Elf)',
    primary: 0x5b7a4c,
    accent: 0xd4af37,
    eye: 0xe6e0a8,
    scale: [0.9, 1.18, 0.9],
  },
  orc: {
    id: 'orc',
    name: 'Brute (Orc)',
    primary: 0x4a5934,
    accent: 0x363a33,
    eye: 0xe86a38,
    scale: [1.3, 1.12, 1.25],
  },
  dwarf: {
    id: 'dwarf',
    name: 'Ironkin (Dwarf)',
    primary: 0x7d6b58,
    accent: 0xb87333,
    eye: 0xffcf99,
    scale: [1.18, 0.78, 1.15],
  },
  vampir: {
    id: 'vampir',
    name: 'Nocturn (Vampir)',
    primary: 0xb8b0a8,
    accent: 0x3b181e,
    eye: 0xd92626,
    scale: [0.96, 1.08, 0.96],
  },
  beastkin: {
    id: 'beastkin',
    name: 'Beastkin',
    primary: 0x8c6342,
    accent: 0xc9a87c,
    eye: 0xffaa33,
    scale: [1.02, 1.02, 1.02],
  },
  reptilian: {
    id: 'reptilian',
    name: 'Lizardfolk (Reptilian)',
    primary: 0x486b4a,
    accent: 0x8ea83e,
    eye: 0xd9b84a,
    scale: [1.05, 1.04, 1.08],
  },
  cyborg: {
    id: 'cyborg',
    name: 'Cyborg / Alien Maju',
    primary: 0x5c6670,
    accent: 0x76c7c0,
    eye: 0x76c7c0,
    scale: [1.04, 1.08, 1.04],
  },
};

export const GENE_SLOTS = [
  { id: 'torso', label: 'Torso / Bentuk Dasar' },
  { id: 'head', label: 'Kepala' },
  { id: 'limbs', label: 'Anggota Gerak / Kaki' },
  { id: 'back', label: 'Punggung / Sayap' },
  { id: 'tail', label: 'Ekor / Senjata' },
];

export const GENE_TRAITS = {
  slime_regen: {
    id: 'slime_regen',
    name: 'Regenerasi Lendir',
    desc: '+2.5 Regen HP/dtk secara pasif.',
  },
  glide: {
    id: 'glide',
    name: 'Melayang / Glide',
    desc: 'Mengurangi gravitasi jatuh 45% saat melompat.',
  },
  high_jump: {
    id: 'high_jump',
    name: 'Lompatan Tinggi',
    desc: '+4.5 Kekuatan lompatan vertikal.',
  },
  contact_poison: {
    id: 'contact_poison',
    name: 'Racun Kontak',
    desc: '+10 Damage racun tambahan saat menabrak musuh.',
  },
  thorns_shell: {
    id: 'thorns_shell',
    name: 'Cangkang Pantul',
    desc: '+15% Armor & pantulkan 8 damage ke penyerang.',
  },
  quad_speed: {
    id: 'quad_speed',
    name: 'Kecepatan Quadruped',
    desc: '+3.2 Kecepatan gerak & +5 kecepatan Dash.',
  },
  diplomacy_aura: {
    id: 'diplomacy_aura',
    name: 'Aura Diplomasi',
    desc: '+15 Max HP & +35% perolehan Diplomasi/Dagang.',
  },
};

const TRAIT_KEYS = Object.keys(GENE_TRAITS);

const NAME_PREFIXES = [
  'Vex', 'Myco', 'Kril', 'Zor', 'Thal', 'Ochre', 'Gloom',
  'Silik', 'Brak', 'Nyx', 'Lich', 'Spora', 'Cora', 'Drak',
];
const NAME_MIDDLES = ['a', 'o', 'u', 'i', 'ar', 'en', 'ok', 'ul'];
const NAME_SUFFIXES = [
  'maw', 'ling', 'vesp', 'drake', 'mite', 'stalker', 'pod',
  'coil', 'wing', 'beast', 'crawler', 'glider', 'shell', 'fang',
];

const SIGNATURE_PREFIXES = [
  'Enzim', 'Ekstrak', 'Inti', 'Serum', 'Katalis', 'Genom', 'Nektar', 'Korteks',
];

/**
 * Deterministic seeded PRNG (Mulberry32).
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

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/**
 * Generates a seeded catalog of unique procedural alien species for a planet.
 * @param {number} seed
 * @param {{ ochre: number, moss: number, terracotta: number, capGlow: number }} biomePalette
 * @param {number} count
 */
export function generatePlanetSpecies(seed, biomePalette, count = 28) {
  const rng = createRng(seed);
  const usedNames = new Set();
  const speciesList = [];

  const baseColors = [
    biomePalette.ochre,
    biomePalette.moss,
    biomePalette.terracotta,
    0x6e5b44,
    0x44573b,
    0x7d4c39,
  ];

  for (let i = 0; i < count; i++) {
    let name = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `${pick(rng, NAME_PREFIXES)}${pick(rng, NAME_MIDDLES)}-${pick(rng, NAME_SUFFIXES)}`;
      if (!usedNames.has(candidate)) {
        name = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!name) name = `Specimen-${i + 1}`;

    const archetype = ARCHETYPES[i % ARCHETYPES.length];
    const materialType = pick(rng, MATERIAL_TYPES);
    const extraLimb = pick(rng, EXTRA_LIMBS);
    const aiTrait = pick(rng, AI_TRAITS);
    const sizeScale = Number((0.72 + rng() * 0.72).toFixed(2));

    const primaryColor = pick(rng, baseColors);
    const accentColor = materialType === 'biolum' ? biomePalette.capGlow : pick(rng, baseColors);

    const dnaType =
      aiTrait === 'aggressive' || aiTrait === 'intelligent'
        ? 'predator'
        : aiTrait === 'territorial'
          ? 'chitin'
          : 'basic';

    const statRoll = rng();
    const signatureDna =
      statRoll < 0.34
        ? {
            name: `${pick(rng, SIGNATURE_PREFIXES)} ${name.split('-')[0]}`,
            dnaType,
            amount: dnaType === 'predator' ? 3 : dnaType === 'chitin' ? 2 : 1,
            statKey: 'attack',
            statValue: 1,
            statBonusLabel: '+1 Serangan',
          }
        : statRoll < 0.67
          ? {
              name: `${pick(rng, SIGNATURE_PREFIXES)} ${name.split('-')[0]}`,
              dnaType,
              amount: dnaType === 'predator' ? 3 : dnaType === 'chitin' ? 2 : 1,
              statKey: 'maxHp',
              statValue: 3,
              statBonusLabel: '+3 Max HP',
            }
          : {
              name: `${pick(rng, SIGNATURE_PREFIXES)} ${name.split('-')[0]}`,
              dnaType,
              amount: dnaType === 'predator' ? 3 : dnaType === 'chitin' ? 2 : 1,
              statKey: 'speed',
              statValue: 0.15,
              statBonusLabel: '+0.15 Gerak',
            };

    const baseHp =
      aiTrait === 'aggressive' || aiTrait === 'territorial'
        ? Math.round(42 * sizeScale)
        : Math.round(28 * sizeScale);

    const partType = GENE_SLOTS[i % GENE_SLOTS.length].id;
    const traitKey = pick(rng, TRAIT_KEYS);
    const trait = GENE_TRAITS[traitKey];
    const id = `sp_${seed}_${i}`;

    speciesList.push({
      id,
      index: i + 1,
      name,
      archetype,
      materialType,
      extraLimb,
      aiTrait,
      sizeScale,
      primaryColor,
      accentColor,
      maxHp: baseHp,
      damage: aiTrait === 'passive' || aiTrait === 'timid' ? 0 : Math.round(10 * sizeScale),
      speed: archetype === 'floater' || archetype === 'serpentine' ? 6.4 : 4.8,
      signatureDna,
      gene: {
        speciesId: id,
        speciesName: name,
        partType,
        traitId: trait.id,
        traitName: trait.name,
        traitDesc: trait.desc,
        archetype,
        color: primaryColor,
        accentColor,
        materialType,
        extraLimb,
      },
    });
  }

  return speciesList;
}

export function createSpeciesMaterial(color, materialType, accentColor) {
  const { bumpMap: scaleBump } = getOrganicScaleTextures(2, 2);
  if (materialType === 'slime') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.1,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
      flatShading: false,
    });
  }
  if (materialType === 'cyber') {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.28,
      metalness: 0.74,
      flatShading: false,
    });
  }
  if (materialType === 'biolum') {
    return new THREE.MeshStandardMaterial({
      color,
      bumpMap: scaleBump,
      bumpScale: 0.06,
      emissive: accentColor,
      emissiveIntensity: 0.45,
      roughness: 0.5,
      flatShading: false,
    });
  }
  return new THREE.MeshStandardMaterial({
    color,
    bumpMap: scaleBump,
    bumpScale: 0.08,
    roughness: 0.84,
    metalness: 0.04,
    flatShading: false,
  });
}

function attachExtraLimb(group, extraLimb, accentMat, bodyHeight) {
  if (extraLimb === 'horns') {
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 4), accentMat);
      horn.position.set(side * 0.22, bodyHeight + 0.32, 0.2);
      horn.rotation.z = -side * 0.35;
      horn.castShadow = true;
      group.add(horn);
    }
  } else if (extraLimb === 'spines') {
    for (let i = 0; i < 3; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.35, 4), accentMat);
      spine.position.set(0, bodyHeight + 0.28, 0.24 - i * 0.28);
      spine.rotation.x = -0.3;
      spine.castShadow = true;
      group.add(spine);
    }
  } else if (extraLimb === 'wings') {
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.42), accentMat);
      wing.position.set(side * 0.55, bodyHeight + 0.12, -0.05);
      wing.rotation.z = side * 0.35;
      wing.castShadow = true;
      group.add(wing);
    }
  } else if (extraLimb === 'tentacles') {
    for (const side of [-1, 1]) {
      const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 0.65, 5), accentMat);
      tent.position.set(side * 0.35, bodyHeight + 0.15, -0.2);
      tent.rotation.z = -side * 0.55;
      tent.castShadow = true;
      group.add(tent);
    }
  }
}

/**
 * Builds a procedural 3D low-poly mesh for a species based on its archetype and traits.
 * @param {ReturnType<typeof generatePlanetSpecies>[number]} species
 * @returns {{ group: THREE.Group, flashMaterials: { mat: THREE.MeshStandardMaterial, baseEmissive: number, baseIntensity: number }[] }}
 */
export function buildSpeciesMesh(species) {
  const group = new THREE.Group();
  const mainMat = createSpeciesMaterial(
    species.primaryColor,
    species.materialType,
    species.accentColor
  );
  const accentMat = createSpeciesMaterial(
    species.accentColor,
    species.materialType === 'biolum' ? 'biolum' : 'rough',
    species.accentColor
  );

  let bodyHeight = 0.85;

  if (species.archetype === 'humanoid') {
    bodyHeight = 1.15;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 4, 6), mainMat);
    torso.position.y = 0.95;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), accentMat);
    head.position.set(0, 1.55, 0.05);
    head.castShadow = true;
    group.add(head);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.14), mainMat);
      arm.position.set(side * 0.45, 0.98, 0.05);
      arm.rotation.z = side * 0.18;
      arm.castShadow = true;
      group.add(arm);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 0.16), mainMat);
      leg.position.set(side * 0.18, 0.3, 0);
      leg.castShadow = true;
      group.add(leg);
    }
  } else if (species.archetype === 'slime') {
    bodyHeight = 0.65;
    const mainBlob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 1), mainMat);
    mainBlob.scale.set(1.15, 0.78, 1.15);
    mainBlob.position.y = 0.45;
    mainBlob.castShadow = true;
    group.add(mainBlob);

    for (const [ox, oy, oz, r] of [
      [-0.36, 0.35, 0.28, 0.24],
      [0.35, 0.32, -0.22, 0.22],
      [0.12, 0.72, 0.1, 0.2],
    ]) {
      const sub = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5), accentMat);
      sub.position.set(ox, oy, oz);
      group.add(sub);
    }
  } else if (species.archetype === 'quadruped') {
    bodyHeight = 0.85;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.48, 1.05), mainMat);
    body.position.y = 0.68;
    body.castShadow = true;
    group.add(body);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 5), accentMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.78, 0.72);
    snout.castShadow = true;
    group.add(snout);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 4), mainMat);
    tail.rotation.x = -Math.PI / 2 + 0.25;
    tail.position.set(0, 0.75, -0.78);
    group.add(tail);

    for (const sx of [-0.28, 0.28]) {
      for (const sz of [-0.36, 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.14), mainMat);
        leg.position.set(sx, 0.24, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }
  } else if (species.archetype === 'insectoid') {
    bodyHeight = 0.7;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 - i * 0.04, 0), i === 1 ? accentMat : mainMat);
      seg.position.set(0, 0.55, 0.38 - i * 0.42);
      seg.castShadow = true;
      group.add(seg);
    }
    for (const side of [-1, 1]) {
      const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 4), accentMat);
      pincer.rotation.x = Math.PI / 2;
      pincer.position.set(side * 0.2, 0.52, 0.76);
      group.add(pincer);

      for (let l = 0; l < 3; l++) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), mainMat);
        leg.position.set(side * 0.42, 0.28, 0.25 - l * 0.32);
        leg.rotation.z = side * -0.5;
        group.add(leg);
      }
    }
  } else if (species.archetype === 'floater') {
    bodyHeight = 1.45;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), mainMat);
    core.position.y = 1.45;
    core.castShadow = true;
    group.add(core);

    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 4), accentMat);
      fin.rotation.z = side * Math.PI / 2;
      fin.position.set(side * 0.65, 1.45, 0);
      group.add(fin);
    }
  } else {
    // serpentine
    bodyHeight = 0.55;
    for (let i = 0; i < 5; i++) {
      const r = 0.34 - i * 0.05;
      const seg = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), i === 0 ? accentMat : mainMat);
      seg.position.set(Math.sin(i * 0.8) * 0.14, 0.38, 0.65 - i * 0.38);
      seg.castShadow = true;
      group.add(seg);
    }
  }

  attachExtraLimb(group, species.extraLimb, accentMat, bodyHeight);
  group.scale.setScalar(species.sizeScale);

  const baseEmissive = species.materialType === 'biolum' ? species.accentColor : 0x000000;
  const baseIntensity = species.materialType === 'biolum' ? 0.45 : 0;

  return {
    group,
    flashMaterials: [
      { mat: mainMat, baseEmissive, baseIntensity },
      { mat: accentMat, baseEmissive, baseIntensity },
    ],
  };
}

/**
 * Builds a stylized low-poly humanoid NPC/Leader mesh for a specific dominant race.
 * @param {keyof typeof HUMANOID_RACES} raceId
 * @param {number} [overallScale]
 */
export function buildRaceHumanoidMesh(raceId, overallScale = 1.0) {
  const race = HUMANOID_RACES[raceId] || HUMANOID_RACES.elf;
  const group = new THREE.Group();
  const { bumpMap: scaleBump } = getOrganicScaleTextures(2, 2);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: race.primary,
    bumpMap: raceId === 'reptilian' ? scaleBump : null,
    bumpScale: 0.07,
    metalness: raceId === 'cyborg' ? 0.68 : 0.08,
    roughness: raceId === 'cyborg' ? 0.28 : 0.75,
    flatShading: false,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: race.accent,
    metalness: raceId === 'dwarf' || raceId === 'cyborg' ? 0.65 : 0.12,
    roughness: 0.48,
    flatShading: false,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: race.eye,
    emissive: race.eye,
    emissiveIntensity: raceId === 'vampir' || raceId === 'cyborg' ? 0.95 : 0.45,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0e0a08, roughness: 0.2 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.62, 6, 12), bodyMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  group.add(torso);

  // Waist belt / sash
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.14, 12), accentMat);
  belt.position.y = 0.72;
  group.add(belt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), bodyMat);
  head.position.set(0, 1.68, 0.04);
  head.castShadow = true;
  group.add(head);

  const jointGeo = new THREE.SphereGeometry(0.1, 8, 6);
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(jointGeo, accentMat);
    shoulder.position.set(side * 0.44, 1.3, 0.04);
    group.add(shoulder);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.46, 4, 8), raceId === 'cyborg' ? accentMat : bodyMat);
    arm.position.set(side * 0.48, 0.98, 0.04);
    arm.rotation.z = side * 0.15;
    arm.castShadow = true;
    group.add(arm);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.46, 4, 8), raceId === 'cyborg' ? accentMat : bodyMat);
    leg.position.set(side * 0.19, 0.31, 0);
    leg.castShadow = true;
    group.add(leg);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), eyeMat);
    eye.position.set(side * 0.11, 1.72, 0.25);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), pupilMat);
    pupil.position.set(0, 0, 0.04);
    eye.add(pupil);
    group.add(eye);
  }

  // Race-specific anatomical features
  if (raceId === 'elf') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 4), bodyMat);
      ear.position.set(side * 0.32, 1.72, 0);
      ear.rotation.z = -side * 1.1;
      group.add(ear);
    }
  } else if (raceId === 'orc') {
    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 4), accentMat);
      tusk.position.set(side * 0.11, 1.56, 0.28);
      group.add(tusk);
    }
  } else if (raceId === 'dwarf') {
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 5), accentMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 1.4, 0.22);
    group.add(beard);
  } else if (raceId === 'vampir') {
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.15, 5), accentMat);
    cloak.position.set(0, 1.05, -0.15);
    group.add(cloak);
  } else if (raceId === 'beastkin') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), accentMat);
      ear.position.set(side * 0.18, 1.98, 0.02);
      group.add(ear);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 5), accentMat);
    tail.rotation.x = -Math.PI / 2 + 0.3;
    tail.position.set(0, 0.72, -0.45);
    group.add(tail);
  } else if (raceId === 'reptilian') {
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 5), bodyMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.64, 0.34);
    group.add(snout);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 5), accentMat);
    tail.rotation.x = -Math.PI / 2 + 0.2;
    tail.position.set(0, 0.68, -0.58);
    group.add(tail);
  } else if (raceId === 'cyborg') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.16), eyeMat);
    visor.position.set(0, 1.72, 0.24);
    group.add(visor);
  }

  group.scale.set(
    race.scale[0] * overallScale,
    race.scale[1] * overallScale,
    race.scale[2] * overallScale
  );

  return {
    group,
    flashMaterials: [
      { mat: bodyMat, baseEmissive: 0x000000, baseIntensity: 0 },
      { mat: accentMat, baseEmissive: 0x000000, baseIntensity: 0 },
    ],
  };
}
