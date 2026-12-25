import * as THREE from 'three';
import { createSpeciesMaterial } from './speciesGenerator.js';
import { getOrganicScaleTextures } from './textures.js';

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

  // Shared organic materials (smooth shading for organic skin & glossy eyes)
  const { bumpMap: scaleBump } = getOrganicScaleTextures(2, 2);
  const skinMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.skin,
    bumpMap: scaleBump,
    bumpScale: 0.08,
    roughness: 0.68,
    metalness: 0.06,
    flatShading: false,
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.belly,
    roughness: 0.78,
    flatShading: false,
  });

  const crestMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.crest,
    roughness: 0.75,
    flatShading: true,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: CREATURE_PALETTE.eye,
    emissive: CREATURE_PALETTE.eyeGlow,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x110c09,
    roughness: 0.15,
  });

  const clawMat = new THREE.MeshStandardMaterial({
    color: CREATURE_PALETTE.claw,
    roughness: 0.85,
    flatShading: true,
  });

  // Smooth high-detail Torso (capsule rotated along Z axis)
  const torsoGeo = new THREE.CapsuleGeometry(0.52, 0.65, 8, 16);
  torsoGeo.rotateX(Math.PI / 2);
  const torso = new THREE.Mesh(torsoGeo, skinMat);
  torso.scale.set(1.05, 0.88, 1.0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Organic underbelly plate
  const bellyGeo = new THREE.SphereGeometry(0.44, 14, 10);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.scale.set(0.92, 0.55, 1.35);
  belly.position.set(0, -0.22, 0.02);
  belly.castShadow = true;
  belly.receiveShadow = true;
  bodyGroup.add(belly);

  // Small dorsal ridge nubs on backGroup (base look before evolutions)
  for (let i = 0; i < 3; i++) {
    const nubGeo = new THREE.ConeGeometry(0.12 - i * 0.02, 0.22 - i * 0.03, 6);
    const nub = new THREE.Mesh(nubGeo, crestMat);
    nub.position.set(0, 0.04, 0.22 - i * 0.26);
    nub.rotation.x = -0.25;
    nub.castShadow = true;
    backGroup.add(nub);
  }

  // Smooth organic Head + brow ridges + lower jaw
  const headGeo = new THREE.SphereGeometry(0.42, 14, 12);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(1.05, 0.86, 1.18);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Snout / jaw + curved fangs
  const snoutGeo = new THREE.ConeGeometry(0.24, 0.4, 10);
  snoutGeo.rotateX(Math.PI / 2);
  const snout = new THREE.Mesh(snoutGeo, bellyMat);
  snout.position.set(0, -0.08, 0.42);
  snout.castShadow = true;
  headGroup.add(snout);

  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.14), crestMat);
    brow.position.set(side * 0.22, 0.23, 0.29);
    brow.rotation.z = side * -0.18;
    headGroup.add(brow);

    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 5), clawMat);
    fang.position.set(side * 0.11, -0.16, 0.5);
    fang.rotation.x = Math.PI - 0.25;
    headGroup.add(fang);
  }

  // Glossy Eyes with Pupils
  const eyeGeo = new THREE.SphereGeometry(0.095, 10, 8);
  const pupilGeo = new THREE.SphereGeometry(0.045, 8, 6);

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.23, 0.13, 0.28);
  const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
  leftPupil.position.set(0, 0, 0.07);
  leftEye.add(leftPupil);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.23, 0.13, 0.28);
  const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
  rightPupil.position.set(0, 0, 0.07);
  rightEye.add(rightPupil);
  headGroup.add(rightEye);

  // Tail base
  const tailGeo = new THREE.ConeGeometry(0.24, 0.85, 10);
  tailGeo.rotateX(-Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, skinMat);
  tail.position.set(0, 0.02, -0.36);
  tail.rotation.x = 0.22;
  tail.castShadow = true;
  tail.receiveShadow = true;
  tailGroup.add(tail);

  // 4 articulated organic legs with hip/knee joints
  const jointGeo = new THREE.SphereGeometry(0.13, 8, 6);
  const upperLegGeo = new THREE.CapsuleGeometry(0.12, 0.2, 4, 8);
  const lowerLegGeo = new THREE.CapsuleGeometry(0.09, 0.2, 4, 8);
  const footGeo = new THREE.ConeGeometry(0.16, 0.18, 6);
  const legPositions = [
    { x: -0.44, z: 0.42, phase: 0 },
    { x: 0.44, z: 0.42, phase: Math.PI },
    { x: -0.46, z: -0.42, phase: Math.PI },
    { x: 0.46, z: -0.42, phase: 0 },
  ];

  const legs = legPositions.map(({ x, z, phase }) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, -0.2, z);

    const hipJoint = new THREE.Mesh(jointGeo, crestMat);
    legPivot.add(hipJoint);

    const upperLeg = new THREE.Mesh(upperLegGeo, skinMat);
    upperLeg.position.y = -0.15;
    upperLeg.castShadow = true;
    legPivot.add(upperLeg);

    const kneeJoint = new THREE.Mesh(jointGeo, crestMat);
    kneeJoint.scale.setScalar(0.8);
    kneeJoint.position.set(0, -0.28, 0.03);
    legPivot.add(kneeJoint);

    const lowerLeg = new THREE.Mesh(lowerLegGeo, skinMat);
    lowerLeg.position.set(0, -0.38, 0.03);
    lowerLeg.castShadow = true;
    legPivot.add(lowerLeg);

    const footMesh = new THREE.Mesh(footGeo, clawMat);
    footMesh.position.set(0, -0.5, 0.06);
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
    gravityScale: 1,
    jumpBonus: 0,
    contactPoison: 0,
    thornsDamage: 0,
    diplomacyMultiplier: 1,
  };

  const splicedGenes = {
    torso: null,
    head: null,
    limbs: null,
    back: null,
    tail: null,
  };

  // Free-form modular attachments (Spore-style)
  const attachments = [];
  const attachmentGroup = new THREE.Group();
  bodyGroup.add(attachmentGroup);

  const spliceMeshes = {
    torso: new THREE.Group(),
    head: new THREE.Group(),
    limbs: new THREE.Group(),
    back: new THREE.Group(),
    tail: new THREE.Group(),
  };
  bodyGroup.add(spliceMeshes.torso);
  headGroup.add(spliceMeshes.head);
  bodyGroup.add(spliceMeshes.limbs);
  backGroup.add(spliceMeshes.back);
  tailGroup.add(spliceMeshes.tail);

  // Move base default meshes into spliceMeshes so they can be swapped cleanly
  bodyGroup.remove(torso);
  bodyGroup.remove(belly);
  spliceMeshes.torso.add(torso, belly);

  headGroup.remove(head);
  headGroup.remove(snout);
  headGroup.remove(leftEye);
  headGroup.remove(rightEye);
  spliceMeshes.head.add(head, snout, leftEye, rightEye);

  const defaultBackNubs = backGroup.children.filter((c) => c !== spliceMeshes.back);
  for (const nub of defaultBackNubs) {
    backGroup.remove(nub);
    spliceMeshes.back.add(nub);
  }

  tailGroup.remove(tail);
  spliceMeshes.tail.add(tail);

  const defaultLegs = legs.slice();
  for (const l of defaultLegs) {
    bodyGroup.remove(l.pivot);
    spliceMeshes.limbs.add(l.pivot);
  }

  function clearGroup(grp) {
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
  }

  function recalcStats() {
    stats.attackBonus = mutationLevels.horns * 8;
    stats.maxHpBonus = mutationLevels.shell * 25;
    stats.damageReduction = Math.min(0.55, mutationLevels.shell * 0.12);
    stats.moveSpeedBonus = mutationLevels.tail * 1.6;
    stats.dashSpeedBonus = mutationLevels.tail * 3.5;
    stats.hpRegenPerSec = mutationLevels.biolum * 1.8;
    stats.gravityScale = 1;
    stats.jumpBonus = 0;
    stats.contactPoison = 0;
    stats.thornsDamage = 0;
    stats.diplomacyMultiplier = 1;

    const allTraits = [
      ...Object.values(splicedGenes).filter(Boolean),
      ...attachments,
    ];
    for (const gene of allTraits) {
      if (!gene) continue;
      if (gene.traitId === 'slime_regen') stats.hpRegenPerSec += 2.5;
      else if (gene.traitId === 'glide') stats.gravityScale = Math.min(stats.gravityScale, 0.55);
      else if (gene.traitId === 'high_jump') stats.jumpBonus += 4.5;
      else if (gene.traitId === 'contact_poison') stats.contactPoison += 10;
      else if (gene.traitId === 'thorns_shell') {
        stats.damageReduction = Math.min(0.65, stats.damageReduction + 0.15);
        stats.thornsDamage += 8;
      } else if (gene.traitId === 'quad_speed') {
        stats.moveSpeedBonus += 3.2;
        stats.dashSpeedBonus += 5.0;
      } else if (gene.traitId === 'diplomacy_aura') {
        stats.maxHpBonus += 15;
        stats.diplomacyMultiplier += 0.35;
      }
    }
  }

  function buildSingleAttachmentMesh(att) {
    const matType = att.material || att.materialType || 'rough';
    const mainMat = createSpeciesMaterial(att.color, matType, att.accentColor || att.color);
    const group = new THREE.Group();

    let geo;
    if (att.partType === 'head' || att.archetype === 'insectoid') {
      geo = new THREE.ConeGeometry(0.16, 0.55, 5);
    } else if (att.partType === 'back' || att.archetype === 'floater') {
      geo = new THREE.BoxGeometry(0.65, 0.1, 0.42);
    } else if (att.partType === 'limbs') {
      geo = new THREE.CapsuleGeometry(0.12, 0.42, 3, 6);
    } else if (att.partType === 'tail' || att.archetype === 'serpentine') {
      geo = new THREE.ConeGeometry(0.2, 0.85, 6);
      geo.rotateX(-Math.PI / 2);
    } else {
      geo =
        att.archetype === 'slime'
          ? new THREE.IcosahedronGeometry(0.3, 1)
          : new THREE.DodecahedronGeometry(0.28, 0);
    }

    const mesh = new THREE.Mesh(geo, mainMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  }

  function rebuildAttachments() {
    clearGroup(attachmentGroup);
    for (let i = 0; i < attachments.length; i++) {
      const att = attachments[i];
      const part = buildSingleAttachmentMesh(att);
      part.position.set(att.position[0], att.position[1], att.position[2]);
      part.rotation.set(att.rotation[0], att.rotation[1], att.rotation[2]);
      part.scale.setScalar(att.scale);
      attachmentGroup.add(part);

      if (att.mirrored && Math.abs(att.position[0]) > 0.04) {
        const twin = buildSingleAttachmentMesh(att);
        twin.position.set(-att.position[0], att.position[1], att.position[2]);
        twin.rotation.set(att.rotation[0], -att.rotation[1], -att.rotation[2]);
        twin.scale.setScalar(att.scale);
        attachmentGroup.add(twin);
      }
    }
  }

  function addAttachment(attData) {
    const id = attData.id || `att_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const item = {
      id,
      speciesId: attData.speciesId,
      speciesName: attData.speciesName || 'Gen Hibrida',
      partType: attData.partType || 'back',
      traitId: attData.traitId,
      traitName: attData.traitName || '',
      traitDesc: attData.traitDesc || '',
      archetype: attData.archetype || 'quadruped',
      color: attData.color ?? 0x6e4e37,
      accentColor: attData.accentColor ?? attData.color ?? 0x8ea83e,
      material: attData.material || attData.materialType || 'rough',
      position: [...(attData.position || [0, 0.4, 0])],
      rotation: [...(attData.rotation || [0, 0, 0])],
      scale: Number(attData.scale) || 1,
      mirrored: Boolean(attData.mirrored),
    };
    attachments.push(item);
    rebuildAttachments();
    recalcStats();
    mutationPulseTimer = 0.55;
    return item;
  }

  function updateAttachment(id, patch) {
    const item = attachments.find((a) => a.id === id);
    if (!item) return null;
    if (patch.position) item.position = [...patch.position];
    if (patch.rotation) item.rotation = [...patch.rotation];
    if (patch.scale !== undefined) item.scale = Number(patch.scale);
    if (patch.mirrored !== undefined) item.mirrored = Boolean(patch.mirrored);
    rebuildAttachments();
    return item;
  }

  function removeAttachment(id) {
    const idx = attachments.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    attachments.splice(idx, 1);
    rebuildAttachments();
    recalcStats();
    return true;
  }

  function setAttachments(list) {
    attachments.length = 0;
    if (Array.isArray(list)) {
      for (const item of list) {
        attachments.push({
          ...item,
          position: [...(item.position || [0, 0.4, 0])],
          rotation: [...(item.rotation || [0, 0, 0])],
          scale: Number(item.scale) || 1,
          mirrored: Boolean(item.mirrored),
        });
      }
    }
    rebuildAttachments();
    recalcStats();
  }

  function getBodyRaycastTargets() {
    return [torso, belly, head, snout, tail];
  }

  function buildHybridSlot(slot, gene) {
    const container = spliceMeshes[slot];
    clearGroup(container);

    if (!gene) {
      // Restore default base parts
      if (slot === 'torso') container.add(torso, belly);
      else if (slot === 'head') container.add(head, snout, leftEye, rightEye);
      else if (slot === 'back') container.add(...defaultBackNubs);
      else if (slot === 'tail') container.add(tail);
      else if (slot === 'limbs') {
        legs.length = 0;
        for (const l of defaultLegs) {
          container.add(l.pivot);
          legs.push(l);
        }
      }
      return;
    }

    const mainMat = createSpeciesMaterial(gene.color, gene.materialType, gene.accentColor);
    const accentMat = createSpeciesMaterial(
      gene.accentColor,
      gene.materialType === 'biolum' ? 'biolum' : 'rough',
      gene.accentColor
    );

    if (slot === 'torso') {
      if (gene.archetype === 'humanoid') {
        const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.8, 4, 7), mainMat);
        t.castShadow = true;
        container.add(t);
      } else if (gene.archetype === 'slime') {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.65, 1), mainMat);
        b.scale.set(1.2, 0.85, 1.2);
        b.castShadow = true;
        container.add(b);
      } else if (gene.archetype === 'insectoid') {
        for (let i = 0; i < 3; i++) {
          const seg = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4 - i * 0.04, 0), i === 1 ? accentMat : mainMat);
          seg.position.set(0, 0, 0.35 - i * 0.38);
          seg.castShadow = true;
          container.add(seg);
        }
      } else if (gene.archetype === 'floater') {
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), mainMat);
        core.scale.set(1.1, 0.9, 1.15);
        core.castShadow = true;
        container.add(core);
      } else {
        const q = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.62, 1.25), mainMat);
        q.castShadow = true;
        container.add(q);
      }
    } else if (slot === 'head') {
      const h = new THREE.Mesh(
        gene.archetype === 'slime'
          ? new THREE.SphereGeometry(0.42, 8, 6)
          : new THREE.DodecahedronGeometry(0.42, 0),
        mainMat
      );
      h.castShadow = true;
      container.add(h);

      if (gene.archetype === 'insectoid') {
        for (const side of [-1, 1]) {
          const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 4), accentMat);
          pincer.rotation.x = Math.PI / 2;
          pincer.position.set(side * 0.22, -0.06, 0.48);
          container.add(pincer);
        }
      } else {
        const sn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 5), accentMat);
        sn.rotation.x = Math.PI / 2;
        sn.position.set(0, -0.05, 0.44);
        container.add(sn);
      }
      container.add(leftEye, rightEye);
    } else if (slot === 'limbs') {
      legs.length = 0;
      const count = gene.archetype === 'insectoid' ? 6 : gene.archetype === 'humanoid' ? 2 : 4;
      const limbGeo =
        gene.archetype === 'insectoid'
          ? new THREE.BoxGeometry(0.1, 0.6, 0.1)
          : new THREE.CapsuleGeometry(0.15, 0.36, 3, 6);

      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const zPos = count === 2 ? 0 : count === 6 ? 0.45 - row * 0.45 : 0.42 - row * 0.84;
        const xPos = side * (gene.archetype === 'insectoid' ? 0.56 : 0.44);

        const pivot = new THREE.Group();
        pivot.position.set(xPos, -0.22, zPos);

        const lm = new THREE.Mesh(limbGeo, mainMat);
        lm.position.y = -0.22;
        if (gene.archetype === 'insectoid') lm.rotation.z = side * -0.28;
        lm.castShadow = true;
        pivot.add(lm);

        const foot = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 4), accentMat);
        foot.position.set(0, -0.48, 0.04);
        pivot.add(foot);

        container.add(pivot);
        legs.push({ pivot, phase: (i % 2 === 0 ? 0 : Math.PI) + row * 0.8 });
      }
    } else if (slot === 'back') {
      if (gene.archetype === 'floater' || gene.extraLimb === 'wings') {
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.55), accentMat);
          wing.position.set(side * 0.65, 0.18, -0.05);
          wing.rotation.z = side * 0.35;
          wing.castShadow = true;
          container.add(wing);
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const plate = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 0.42, 5),
            i % 2 === 0 ? mainMat : accentMat
          );
          plate.position.set(0, 0.12, 0.32 - i * 0.25);
          plate.rotation.x = -0.35;
          plate.castShadow = true;
          container.add(plate);
        }
      }
    } else if (slot === 'tail') {
      if (gene.archetype === 'serpentine') {
        for (let i = 0; i < 4; i++) {
          const seg = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.24 - i * 0.04, 0),
            i % 2 === 0 ? mainMat : accentMat
          );
          seg.position.set(Math.sin(i) * 0.1, 0.02, -0.25 - i * 0.34);
          seg.castShadow = true;
          container.add(seg);
        }
      } else {
        const tl = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.15, 6), mainMat);
        tl.rotation.x = -Math.PI / 2 + 0.18;
        tl.position.set(0, 0.06, -0.5);
        tl.castShadow = true;
        container.add(tl);
      }
    }
  }

  function applyGeneSplice(slot, gene) {
    if (!(slot in splicedGenes)) return;
    splicedGenes[slot] = gene || null;
    buildHybridSlot(slot, gene || null);
    recalcStats();
    mutationPulseTimer = 0.65;
  }

  let walkCycle = 0;
  let mutationPulseTimer = 0;
  let currentEvolutionPath = null;
  const pathAttachments = [];
  const animatedTentacles = [];

  function clearEvolutionPath() {
    for (let i = 0; i < pathAttachments.length; i++) {
      const { parent, obj } = pathAttachments[i];
      parent.remove(obj);
    }
    pathAttachments.length = 0;
    animatedTentacles.length = 0;
    root.scale.set(1, 1, 1);
  }

  function attachPathMesh(parent, obj) {
    parent.add(obj);
    pathAttachments.push({ parent, obj });
  }

  function buildApexPath() {
    root.scale.set(1.26, 1.26, 1.26);

    const fangMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.apexGlow,
      emissive: CREATURE_PALETTE.apexEmissive,
      emissiveIntensity: 0.75,
      roughness: 0.28,
      metalness: 0.2,
      flatShading: true,
    });

    // Glowing red-orange crystal fangs on headGroup
    const headFangGroup = new THREE.Group();
    for (const side of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 4), fangMat);
      fang.position.set(side * 0.2, -0.18, 0.44);
      fang.rotation.x = Math.PI - 0.15;
      fang.castShadow = true;
      headFangGroup.add(fang);
    }
    attachPathMesh(headGroup, headFangGroup);

    // Glowing crystal claws on all 4 legs
    for (let i = 0; i < legs.length; i++) {
      const clawCluster = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 4), fangMat);
      clawCluster.position.set(0, -0.45, 0.16);
      clawCluster.rotation.x = Math.PI / 2 - 0.2;
      clawCluster.castShadow = true;
      attachPathMesh(legs[i].pivot, clawCluster);
    }

    // Spiked tail barbs on tailGroup
    const barbGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const barb = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 4), fangMat);
      barb.position.set(0, 0.22, -0.35 - i * 0.32);
      barb.rotation.x = -0.5;
      barb.castShadow = true;
      barbGroup.add(barb);
    }
    attachPathMesh(tailGroup, barbGroup);
  }

  function buildBioHivePath() {
    const crownMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.hiveCrown,
      emissive: CREATURE_PALETTE.sporeGlow,
      emissiveIntensity: 0.65,
      roughness: 0.45,
      flatShading: true,
    });
    const tentacleMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.hiveTentacle,
      roughness: 0.78,
      flatShading: true,
    });

    // Spore crown around headGroup
    const crownGroup = new THREE.Group();
    const podCount = 6;
    for (let i = 0; i < podCount; i++) {
      const angle = (i / podCount) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), crownMat);
      pod.position.set(Math.cos(angle) * 0.38, 0.34, Math.sin(angle) * 0.38);
      pod.castShadow = true;
      crownGroup.add(pod);
    }
    attachPathMesh(headGroup, crownGroup);

    // Writhing dorsal tentacles on backGroup
    const tentacleGroup = new THREE.Group();
    const tentacleOffsets = [
      { x: -0.32, z: 0.15, rz: 0.45, phase: 0 },
      { x: 0.32, z: 0.15, rz: -0.45, phase: 1.4 },
      { x: -0.36, z: -0.25, rz: 0.55, phase: 2.6 },
      { x: 0.36, z: -0.25, rz: -0.55, phase: 4.0 },
    ];
    for (const cfg of tentacleOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.x, 0.08, cfg.z);
      pivot.rotation.z = cfg.rz;

      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.65, 5), tentacleMat);
      seg1.position.y = 0.32;
      seg1.castShadow = true;
      pivot.add(seg1);

      const tip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), crownMat);
      tip.position.y = 0.68;
      pivot.add(tip);

      tentacleGroup.add(pivot);
      animatedTentacles.push({ pivot, baseRz: cfg.rz, phase: cfg.phase });
    }
    attachPathMesh(backGroup, tentacleGroup);
  }

  function buildCyberPath() {
    const metalMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.cyberMetal,
      metalness: 0.72,
      roughness: 0.32,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.cyberTrim,
      emissive: CREATURE_PALETTE.cyberTrim,
      emissiveIntensity: 0.55,
      metalness: 0.4,
      roughness: 0.3,
      flatShading: true,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: CREATURE_PALETTE.cyberCore,
      emissive: CREATURE_PALETTE.cyberCore,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      flatShading: true,
    });

    // Sensor visor on headGroup
    const visorGroup = new THREE.Group();
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.22), visorMat);
    visor.position.set(0, 0.14, 0.34);
    visorGroup.add(visor);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.48, 5), metalMat);
    antenna.position.set(0.3, 0.38, 0.05);
    visorGroup.add(antenna);
    attachPathMesh(headGroup, visorGroup);

    // Metallic armor pauldrons & twin dorsal thrusters on backGroup
    const techGroup = new THREE.Group();
    const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.95), metalMat);
    chestArmor.position.set(0, 0.05, 0.02);
    chestArmor.castShadow = true;
    techGroup.add(chestArmor);

    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.65, 6), metalMat);
      pod.rotation.x = Math.PI / 2 - 0.2;
      pod.position.set(side * 0.46, 0.24, -0.15);
      pod.castShadow = true;
      techGroup.add(pod);

      const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 6), trimMat);
      nozzle.rotation.x = -Math.PI / 2 - 0.2;
      nozzle.position.set(side * 0.46, 0.18, -0.52);
      techGroup.add(nozzle);
    }
    attachPathMesh(backGroup, techGroup);
  }

  /**
   * Applies Stage 2 Evolution Path ('apex' | 'biohive' | 'cyber' | null).
   * @param {'apex' | 'biohive' | 'cyber' | null} pathId
   */
  function applyEvolutionPath(pathId) {
    clearEvolutionPath();
    currentEvolutionPath = pathId || null;

    if (pathId === 'apex') buildApexPath();
    else if (pathId === 'biohive') buildBioHivePath();
    else if (pathId === 'cyber') buildCyberPath();

    if (pathId) {
      mutationPulseTimer = 0.85;
    }
  }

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
    recalcStats();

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
    splicedGenes,
    attachments,
    applyMutation,
    applyGeneSplice,
    addAttachment,
    updateAttachment,
    removeAttachment,
    setAttachments,
    getBodyRaycastTargets,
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
      const idleBreath = Math.sin(elapsed * 2.5) * 0.032;
      const weightShiftX =
        isGrounded && speedRatio > 0.02
          ? Math.sin(walkCycle) * 0.055 * speedRatio
          : 0;
      const pulseScale =
        mutationPulseTimer > 0
          ? Math.sin((mutationPulseTimer / 0.65) * Math.PI) * 0.24
          : 0;

      bodyGroup.position.y = 0.85 + walkBounce;
      bodyGroup.position.x = THREE.MathUtils.lerp(bodyGroup.position.x, weightShiftX, delta * 10);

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
          1 + idleBreath * 0.65 + pulseScale,
          1 - idleBreath * 0.45 + pulseScale,
          1 + idleBreath * 0.55 + pulseScale
        );
        // Forward lean & gentle waddle while moving
        const targetPitch = 0.14 * speedRatio;
        const targetRoll = Math.sin(walkCycle) * 0.075 * speedRatio;
        bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, targetPitch, delta * 10);
        bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, targetRoll, delta * 10);
      }

      // Head bob & idle look
      headGroup.rotation.x =
        -bodyGroup.rotation.x * 0.5 + Math.sin(elapsed * 1.8) * 0.04;
      headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.06 * (1 - speedRatio);

      // Rhythmic tail wave
      tailGroup.rotation.y =
        Math.sin(walkCycle) * 0.26 * speedRatio +
        Math.sin(elapsed * 2.2) * 0.09 * (1 - speedRatio);
      tailGroup.rotation.x = Math.cos(walkCycle * 2) * 0.06 * speedRatio;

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

      // Bio-Hive dorsal tentacle sway
      for (let i = 0; i < animatedTentacles.length; i++) {
        const t = animatedTentacles[i];
        t.pivot.rotation.z = t.baseRz + Math.sin(elapsed * 3.4 + t.phase) * 0.16;
        t.pivot.rotation.x = Math.cos(elapsed * 2.6 + t.phase) * 0.12;
      }
    },
  };
}
