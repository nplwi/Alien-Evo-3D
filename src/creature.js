import * as THREE from 'three';

const CREATURE_PALETTE = {
  skin: 0x4e663b,
  belly: 0x8e6b43,
  crest: 0x3b4d2b,
  eye: 0xd9a441,
  eyeGlow: 0x8a6518,
  claw: 0x2c241d,
};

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
 * Builds the main playable low-poly organic alien creature with evolution anchors.
 * @returns {{
 *   group: THREE.Group,
 *   anchors: {
 *     bodyGroup: THREE.Group,
 *     headGroup: THREE.Group,
 *     backGroup: THREE.Group,
 *     tailGroup: THREE.Group,
 *   },
 *   update: (elapsed: number, delta: number, state: { speedRatio: number, isGrounded: boolean, verticalVelocity: number }) => void
 * }}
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

  let walkCycle = 0;

  return {
    group: root,
    anchors: {
      bodyGroup,
      headGroup,
      backGroup,
      tailGroup,
    },
    update(elapsed, delta, { speedRatio, isGrounded, verticalVelocity }) {
      if (speedRatio > 0.02 && isGrounded) {
        walkCycle += delta * (7.5 + speedRatio * 5.5);
      }

      // Vertical bounce & breathing
      const walkBounce =
        isGrounded && speedRatio > 0.02
          ? Math.abs(Math.sin(walkCycle)) * 0.13 * speedRatio
          : 0;
      const idleBreath = Math.sin(elapsed * 2.5) * 0.025;

      bodyGroup.position.y = 0.85 + walkBounce;

      // Squash & stretch when jumping/falling vs idle breathing
      if (!isGrounded) {
        const stretch = THREE.MathUtils.clamp(verticalVelocity * 0.018, -0.14, 0.16);
        bodyGroup.scale.set(1 - stretch * 0.4, 1 + stretch, 1 - stretch * 0.4);
        bodyGroup.rotation.x = THREE.MathUtils.clamp(-verticalVelocity * 0.03, -0.28, 0.25);
        bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, 0, delta * 8);
      } else {
        bodyGroup.scale.set(1 + idleBreath * 0.5, 1 - idleBreath * 0.4, 1 + idleBreath * 0.5);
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
