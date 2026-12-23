import * as THREE from 'three';

const CREATURE_PALETTE = {
  skin: 0x4e663b,
  belly: 0x8e6b43,
  crest: 0x3b4d2b,
  eye: 0xd9a441,
  eyeGlow: 0x8a6518,
  claw: 0x2c241d,
  crystal: 0xd99b43,
  crystalGlow: 0x8f5d14,
  chitinPlate: 0x9c6533,
  chitinRidge: 0x5c3a1d,
  tailFin: 0x6f8f22,
  biolumNode: 0xb5cc47,
};

export const MUTATION_DEFS = {
  horns: {
    id: 'horns',
    name: 'Tanduk Kristal',
    slotLabel: 'KEPALA',
    maxLevel: 4,
    effectText: '+8 Damage Serangan / Lv',
    baseCost: { basic: 2, chitin: 1, predator: 0 },
  },
  shell: {
    id: 'shell',
    name: 'Cangkang Kitin',
    slotLabel: 'PUNGGUNG',
    maxLevel: 4,
    effectText: '+25 Max HP & +12% Armor / Lv',
    baseCost: { basic: 1, chitin: 2, predator: 0 },
  },
  tail: {
    id: 'tail',
    name: 'Ekor & Kaki Panjang',
    slotLabel: 'EKOR',
    maxLevel: 4,
    effectText: '+1.6 Gerak & +3.5 Dash / Lv',
    baseCost: { basic: 2, chitin: 0, predator: 1 },
  },
  biolum: {
    id: 'biolum',
    name: 'Kelenjar Bioluminesensi',
    slotLabel: 'TUBUH',
    maxLevel: 4,
    effectText: 'Cahaya & +1.8 Regen HP/dtk / Lv',
    baseCost: { basic: 3, chitin: 1, predator: 1 },
  },
};

/**
 * Computes DNA cost for upgrading a mutation to `nextLevel` (1-indexed).
 * @param {string} type
 * @param {number} nextLevel
 * @returns {{ basic: number, chitin: number, predator: number }}
 */
export function getMutationCost(type, nextLevel) {
  const def = MUTATION_DEFS[type];
  if (!def) return { basic: 0, chitin: 0, predator: 0 };
  return {
    basic: def.baseCost.basic * nextLevel,
    chitin: def.baseCost.chitin * nextLevel,
    predator: def.baseCost.predator * nextLevel,
  };
}

/**
 * Shortest-angle interpolation between two Y-axis angles (radians).
 * @param {number} current
 * @param {number} target
 * @param {number} factor
 * @returns {number}
 */
export function lerpAngle(current, target, factor) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

/**
 * Builds the main playable low-poly organic alien creature with modular evolution anchors.
 */
export function createPlayer() {
  const root = new THREE.Group();

  // Evolution anchor hierarchy
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.85;
  root.add(bodyGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.35, 0.72);
  bodyGroup.add(headGroup);

  const backGroup = new THREE.Group();
  backGroup.position.set(0, 0.48, -0.05);
  bodyGroup.add(backGroup);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.02, -0.78);
  bodyGroup.add(tailGroup);

  // Shared low-poly materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.skin,
    roughness: 0.78,
    metalness: 0.05,
    flatShading: true,
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.belly,
    roughness: 0.85,
    flatShading: true,
  });

  const crestMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.crest,
    roughness: 0.8,
    flatShading: true,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.eye,
    emissive: CREATURE_PALETTE.eyeGlow,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    flatShading: true,
  });

  const clawMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.claw,
    roughness: 0.9,
    flatShading: true,
  });

  // Torso (capsule rotated along Z axis)
  const torsoGeo = new THREE.CapsuleGeometry(0.52, 0.65, 4, 7);
  torsoGeo.rotateX(Math.PI / 2);
  const torso = new THREE.Mesh(torsoGeo, skinMat);
  torso.scale.set(1.05, 0.88, 1.0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Organic underbelly plate
  const bellyGeo = new THREE.SphereGeometry(0.44, 7, 5);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(0.92, 0.55, 1.35);
  belly.position.set(0, -0.22, 0.02);
  belly.castShadow = true;
  belly.receiveShadow = true;
  bodyGroup.add(belly);

  // Small dorsal ridge nubs on backGroup (base look before evolutions)
  for (let i = 0; i < 3; i++) {
    const nubGeo = new THREE.ConeGeometry(0.12 - i * 0.02, 0.22 - i * 0.03, 5);
    const nub = new THREE.Mesh(nubGeo, crestMat);
    nub.position.set(0, 0.04, 0.22 - i * 0.26);
    nub.rotation.x = -0.25;
    nub.castShadow = true;
    backGroup.add(nub);
  }

  // Head
  const headGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(1.05, 0.88, 1.18);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Snout / jaw
  const snoutGeo = new THREE.ConeGeometry(0.24, 0.4, 6);
  snoutGeo.rotateX(Math.PI / 2);
  const snout = new THREE.Mesh(snoutGeo, bellyMat);
  snout.position.set(0, -0.08, 0.42);
  snout.castShadow = true;
  headGroup.add(snout);

  // Eyes
  const eyeGeo = new THREE.IcosahedronGeometry(0.095, 0);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.24, 0.14, 0.28);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.24, 0.14, 0.28);
  headGroup.add(rightEye);

  // Tail base
  const tailGeo = new THREE.ConeGeometry(0.24, 0.85, 6);
  tailGeo.rotateX(-Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, skinMat);
  tail.position.set(0, 0.02, -0.36);
  tail.rotation.x = 0.22;
  tail.castShadow = true;
  tail.receiveShadow = true;
  tailGroup.add(tail);

  // 4 stubby organic legs
  const legGeo = new THREE.CapsuleGeometry(0.14, 0.34, 3, 6);
  const footGeo = new THREE.ConeGeometry(0.17, 0.18, 5);
  const legPositions = [
    { x: -0.44, z: 0.42, phase: 0 },
    { x: 0.44, z: 0.42, phase: Math.PI },
    { x: -0.46, z: -0.42, phase: Math.PI },
    { x: 0.46, z: -0.42, phase: 0 },
  ];

  const legs = legPositions.map(({ x, z, phase }) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, -0.22, z);

    const legMesh = new THREE.Mesh(legGeo, skinMat);
    legMesh.position.y = -0.22;
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    legPivot.add(legMesh);

    const footMesh = new THREE.Mesh(footGeo, clawMat);
    footMesh.position.set(0, -0.45, 0.04);
    footMesh.castShadow = true;
    legPivot.add(footMesh);

    bodyGroup.add(legPivot);
    return { pivot: legPivot, phase };
  });

  // Mutation levels & derived combat/movement stats
  const mutationLevels = {
    horns: 0,
    shell: 0,
    tail: 0,
    biolum: 0,
  };

  const mutationMeshes = {
    horns: null,
    shell: null,
    tail: null,
    biolum: null,
  };

  const stats = {
    attackBonus: 0,
    maxHpBonus: 0,
    damageReduction: 0,
    moveSpeedBonus: 0,
    dashSpeedBonus: 0,
    hpRegenPerSec: 0,
  };

  let walkCycle = 0;
  let mutationPulseTimer = 0;

  function buildHornsMesh(level) {
    const group = new THREE.Group();
    const crystalMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.crystal,
      emissive: CREATURE_PALETTE.crystalGlow,
      emissiveIntensity: 0.35 + level * 0.12,
      roughness: 0.32,
      metalness: 0.2,
      flatShading: true,
    });

    const scale = 0.85 + level * 0.22;
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.11 * scale, 0.52 * scale, 5),
        crystalMat
      );
      horn.position.set(side * 0.24, 0.34, 0.08);
      horn.rotation.z = -side * 0.38;
      horn.rotation.x = 0.28;
      horn.castShadow = true;
      group.add(horn);
    }

    if (level >= 2) {
      const centerHorn = new THREE.Mesh(
        new THREE.ConeGeometry(0.09 * scale, 0.42 * scale, 5),
        crystalMat
      );
      centerHorn.position.set(0, 0.3, 0.34);
      centerHorn.rotation.x = 0.65;
      centerHorn.castShadow = true;
      group.add(centerHorn);
    }

    return group;
  }

  function buildShellMesh(level) {
    const group = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.chitinPlate,
      roughness: 0.58,
      metalness: 0.15,
      flatShading: true,
    });
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.chitinRidge,
      roughness: 0.72,
      flatShading: true,
    });

    const plateCount = Math.min(4, level + 1);
    const widthScale = 0.9 + level * 0.12;
    for (let i = 0; i < plateCount; i++) {
      const zOffset = 0.34 - i * 0.26;
      const plate = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 0),
        plateMat
      );
      plate.scale.set(1.35 * widthScale, 0.36, 0.68);
      plate.position.set(0, 0.04, zOffset);
      plate.castShadow = true;
      plate.receiveShadow = true;
      group.add(plate);

      if (level >= 2) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), ridgeMat);
        spike.position.set(0, 0.16, zOffset);
        spike.rotation.x = -0.25;
        spike.castShadow = true;
        group.add(spike);
      }
    }

    return group;
  }

  function buildTailMesh(level) {
    const group = new THREE.Group();
    const extMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.skin,
      roughness: 0.75,
      flatShading: true,
    });
    const finMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.tailFin,
      emissive: CREATURE_PALETTE.tailFin,
      emissiveIntensity: 0.2,
      roughness: 0.55,
      flatShading: true,
    });

    const length = 0.7 + level * 0.34;
    const ext = new THREE.Mesh(new THREE.ConeGeometry(0.18, length, 6), extMat);
    ext.rotation.x = -Math.PI / 2 + 0.14;
    ext.position.set(0, 0.08, -0.55 - length * 0.35);
    ext.castShadow = true;
    group.add(ext);

    const finCount = level;
    for (let i = 0; i < finCount; i++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32, 4), finMat);
      fin.position.set(0, 0.22, -0.62 - i * 0.28);
      fin.rotation.x = -0.45;
      fin.castShadow = true;
      group.add(fin);
    }

    return group;
  }

  function buildBiolumMesh(level) {
    const group = new THREE.Group();
    const glandMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.biolumNode,
      emissive: CREATURE_PALETTE.biolumNode,
      emissiveIntensity: 0.85 + level * 0.2,
      roughness: 0.3,
      flatShading: true,
    });

    const nodePositions = [
      [-0.45, 0.22, 0.25],
      [0.45, 0.22, 0.25],
      [-0.46, 0.2, -0.25],
      [0.46, 0.2, -0.25],
      [0, 0.42, 0.35],
      [0, 0.42, -0.35],
    ];
    const activeNodes = Math.min(nodePositions.length, 2 + level);
    const nodeGeo = new THREE.IcosahedronGeometry(0.11 + level * 0.015, 0);

    for (let i = 0; i < activeNodes; i++) {
      const [x, y, z] = nodePositions[i];
      const node = new THREE.Mesh(nodeGeo, glandMat);
      node.position.set(x, y, z);
      group.add(node);
    }

    const light = new THREE.PointLight(
      CREATURE_PALETTE.biolumNode,
      1.6 + level * 0.7,
      10 + level * 3,
      1.6
    );
    light.position.set(0, 0.55, 0);
    group.add(light);

    return group;
  }

  /**
   * Applies a mutation upgrade, updating stats and attaching/scaling 3D meshes in real-time.
   * @param {'horns' | 'shell' | 'tail' | 'biolum'} type
   * @param {number} level
   */
  function applyMutation(type, level) {
    if (!(type in mutationLevels)) return;
    mutationLevels[type] = level;

    const anchorMap = {
      horns: headGroup,
      shell: backGroup,
      tail: tailGroup,
      biolum: bodyGroup,
    };

    const builderMap = {
      horns: buildHornsMesh,
      shell: buildShellMesh,
      tail: buildTailMesh,
      biolum: buildBiolumMesh,
    };

    const targetAnchor = anchorMap[type];
    if (mutationMeshes[type]) {
      targetAnchor.remove(mutationMeshes[type]);
      mutationMeshes[type] = null;
    }

    if (level > 0) {
      const meshGroup = builderMap[type](level);
      targetAnchor.add(meshGroup);
      mutationMeshes[type] = meshGroup;
    }

    // Recalculate derived stats
    stats.attackBonus = mutationLevels.horns * 8;
    stats.maxHpBonus = mutationLevels.shell * 25;
    stats.damageReduction = Math.min(0.55, mutationLevels.shell * 0.12);
    stats.moveSpeedBonus = mutationLevels.tail * 1.6;
    stats.dashSpeedBonus = mutationLevels.tail * 3.5;
    stats.hpRegenPerSec = mutationLevels.biolum * 1.8;

    // Trigger short visual celebration pulse
    mutationPulseTimer = 0.65;
  }

  return {
    group: root,
    anchors: {
      bodyGroup,
      headGroup,
      backGroup,
      tailGroup,
    },
    stats,
    mutationLevels,
    applyMutation,
    update(elapsed, delta, { speedRatio, isGrounded, verticalVelocity }) {
      if (speedRatio > 0.02 && isGrounded) {
        walkCycle += delta * (7.5 + speedRatio * 5.5);
      }

      if (mutationPulseTimer > 0) {
        mutationPulseTimer = Math.max(0, mutationPulseTimer - delta);
      }

      // Vertical bounce & breathing
      const walkBounce =
        isGrounded && speedRatio > 0.02
          ? Math.abs(Math.sin(walkCycle)) * 0.13 * speedRatio
          : 0;
      const idleBreath = Math.sin(elapsed * 2.5) * 0.025;
      const pulseScale =
        mutationPulseTimer > 0
          ? Math.sin((mutationPulseTimer / 0.65) * Math.PI) * 0.24
          : 0;

      bodyGroup.position.y = 0.85 + walkBounce;

      // Squash & stretch when jumping/falling vs idle breathing
      if (!isGrounded) {
        const stretch = THREE.MathUtils.clamp(verticalVelocity * 0.018, -0.14, 0.16);
        bodyGroup.scale.set(
          1 - stretch * 0.4 + pulseScale,
          1 + stretch + pulseScale,
          1 - stretch * 0.4 + pulseScale
        );
        bodyGroup.rotation.x = THREE.MathUtils.clamp(-verticalVelocity * 0.03, -0.28, 0.25);
        bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, 0, delta * 8);
      } else {
        bodyGroup.scale.set(
          1 + idleBreath * 0.5 + pulseScale,
          1 - idleBreath * 0.4 + pulseScale,
          1 + idleBreath * 0.5 + pulseScale
        );
        // Forward lean & gentle waddle while moving
        const targetPitch = 0.14 * speedRatio;
        const targetRoll = Math.sin(walkCycle) * 0.065 * speedRatio;
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, targetPitch, delta * 10);
        bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, targetRoll, delta * 10);
      }

      // Head bob & idle look
      headGroup.rotation.x =
        -bodyGroup.rotation.x * 0.5 + Math.sin(elapsed * 1.8) * 0.04;
      headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.06 * (1 - speedRatio);

      // Tail wag
      tailGroup.rotation.y =
        Math.sin(walkCycle) * 0.22 * speedRatio +
        Math.sin(elapsed * 2.2) * 0.08 * (1 - speedRatio);

      // Leg stride animation
      for (let i = 0; i < legs.length; i++) {
        const leg = legs[i];
        if (!isGrounded) {
          leg.pivot.rotation.x = THREE.MathUtils.lerp(leg.pivot.rotation.x, 0.35, delta * 10);
        } else if (speedRatio > 0.02) {
          leg.pivot.rotation.x = Math.sin(walkCycle + leg.phase) * 0.55 * speedRatio;
        } else {
          leg.pivot.rotation.x = THREE.MathUtils.lerp(leg.pivot.rotation.x, 0, delta * 10);
        }
      }
    },
  };
}
