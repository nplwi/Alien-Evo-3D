import './style.css';
import * as THREE from 'three';
import { createWorld, getTerrainHeight } from './world.js';
import { createPlayer, lerpAngle } from './creature.js';
import { createEvolutionUI } from './ui.js';

const ARENA_RADIUS = 68;
const BASE_MOVE_SPEED = 12;
const BASE_DASH_SPEED = 26;
const DASH_DURATION = 0.22;
const DASH_COOLDOWN = 0.85;
const JUMP_VELOCITY = 11.5;
const GRAVITY = 28;
const JUMP_COOLDOWN = 0.45;
const BASE_MAX_HP = 100;
const CAMERA_OFFSET = new THREE.Vector3(0, 11, 17);
const CAMERA_LOOK_HEIGHT = 1.4;

const container = document.getElementById('app') || document.body;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  0.1,
  300
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

const world = createWorld(scene);
const player = createPlayer();
player.group.position.set(0, getTerrainHeight(0, 0), 0);
scene.add(player.group);

// Initialize third-person camera behind and above player
const cameraTarget = new THREE.Vector3(
  player.group.position.x,
  player.group.position.y + CAMERA_LOOK_HEIGHT,
  player.group.position.z
);
camera.position.copy(player.group.position).add(CAMERA_OFFSET);
camera.lookAt(cameraTarget);

// HUD elements
const hpValueEl = document.getElementById('hp-value');
const hpFillEl = document.getElementById('hp-fill');
const hpTrackEl = document.querySelector('.hp-track');
const dnaBasicEl = document.getElementById('dna-basic');
const dnaChitinEl = document.getElementById('dna-chitin');
const dnaPredatorEl = document.getElementById('dna-predator');

// Player progression & vitals state
const playerState = {
  hp: BASE_MAX_HP,
  maxHp: BASE_MAX_HP,
  dna: {
    basic: 0,
    chitin: 0,
    predator: 0,
  },
};

function updateHud() {
  const clampedHp = Math.max(0, Math.round(playerState.hp));
  const pct = Math.max(0, Math.min(100, (clampedHp / playerState.maxHp) * 100));

  if (hpValueEl) hpValueEl.textContent = `${clampedHp} / ${playerState.maxHp}`;
  if (hpFillEl) {
    hpFillEl.style.width = `${pct}%`;
    hpFillEl.classList.toggle('is-low', pct <= 30);
  }
  if (hpTrackEl) {
    hpTrackEl.setAttribute('aria-valuemax', String(playerState.maxHp));
    hpTrackEl.setAttribute('aria-valuenow', String(clampedHp));
  }

  if (dnaBasicEl) dnaBasicEl.textContent = String(playerState.dna.basic);
  if (dnaChitinEl) dnaChitinEl.textContent = String(playerState.dna.chitin);
  if (dnaPredatorEl) dnaPredatorEl.textContent = String(playerState.dna.predator);
}

const evolutionUI = createEvolutionUI({
  player,
  playerState,
  baseMaxHp: BASE_MAX_HP,
  onHudUpdate: updateHud,
});

updateHud();

// Input state (WASD + Arrow keys + Space + Shift Dash + E Cocoon)
const keys = new Set();
let jumpQueued = false;
let dashQueued = false;

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyE' && !event.repeat) {
    event.preventDefault();
    keys.clear();
    evolutionUI.toggle();
    return;
  }

  if (event.code === 'Escape' && evolutionUI.isOpen()) {
    event.preventDefault();
    evolutionUI.close();
    return;
  }

  if (evolutionUI.isOpen()) return;

  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) jumpQueued = true;
  }
  if ((event.code === 'ShiftLeft' || event.code === 'ShiftRight') && !event.repeat) {
    dashQueued = true;
  }
  keys.add(event.code);
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  jumpQueued = false;
  dashQueued = false;
});

function handleResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
}

window.addEventListener('resize', handleResize);

const moveDir = new THREE.Vector3();
const dashDir = new THREE.Vector3(0, 0, 1);
const playerKnockback = new THREE.Vector3();
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();

let verticalVelocity = 0;
let isGrounded = true;
let jumpCooldownTimer = 0;
let dashTimer = 0;
let dashCooldownTimer = 0;
let invulnTimer = 0;
let facingAngle = 0;

const clock = new THREE.Clock();

function updatePlayer(delta) {
  if (jumpCooldownTimer > 0) jumpCooldownTimer = Math.max(0, jumpCooldownTimer - delta);
  if (dashCooldownTimer > 0) dashCooldownTimer = Math.max(0, dashCooldownTimer - delta);
  if (dashTimer > 0) dashTimer = Math.max(0, dashTimer - delta);
  if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - delta);

  // Passive HP regeneration from Bioluminescence mutation
  if (player.stats.hpRegenPerSec > 0 && playerState.hp < playerState.maxHp) {
    const prevRounded = Math.round(playerState.hp);
    playerState.hp = Math.min(
      playerState.maxHp,
      playerState.hp + player.stats.hpRegenPerSec * delta
    );
    if (Math.round(playerState.hp) !== prevRounded) {
      updateHud();
    }
  }

  let inputX = 0;
  let inputZ = 0;

  if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;

  moveDir.set(inputX, 0, inputZ);
  const hasInput = moveDir.lengthSq() > 0;
  if (hasInput) {
    moveDir.normalize();
    const targetAngle = Math.atan2(moveDir.x, moveDir.z);
    facingAngle = lerpAngle(facingAngle, targetAngle, 1 - Math.exp(-12 * delta));
    player.group.rotation.y = facingAngle;
  }

  // Trigger dash in movement direction (or current facing direction)
  if (dashQueued && dashCooldownTimer <= 0 && dashTimer <= 0) {
    dashTimer = DASH_DURATION;
    dashCooldownTimer = DASH_COOLDOWN;
    invulnTimer = Math.max(invulnTimer, DASH_DURATION + 0.12);
    if (hasInput) {
      dashDir.copy(moveDir);
    } else {
      dashDir.set(Math.sin(facingAngle), 0, Math.cos(facingAngle)).normalize();
    }
  }
  dashQueued = false;

  const moveSpeed = BASE_MOVE_SPEED + player.stats.moveSpeedBonus;
  const dashSpeed = BASE_DASH_SPEED + player.stats.dashSpeedBonus;
  const isDashing = dashTimer > 0;
  const speedMultiplier = isGrounded ? 1 : 0.92;
  const activeVelX = isDashing
    ? dashDir.x * dashSpeed
    : moveDir.x * moveSpeed * speedMultiplier;
  const activeVelZ = isDashing
    ? dashDir.z * dashSpeed
    : moveDir.z * moveSpeed * speedMultiplier;

  const nextX = player.group.position.x + (activeVelX + playerKnockback.x) * delta;
  const nextZ = player.group.position.z + (activeVelZ + playerKnockback.z) * delta;
  playerKnockback.multiplyScalar(Math.exp(-10 * delta));

  // Clamp movement inside circular planetary arena
  const distFromCenter = Math.hypot(nextX, nextZ);
  if (distFromCenter > ARENA_RADIUS) {
    const scale = ARENA_RADIUS / distFromCenter;
    player.group.position.x = nextX * scale;
    player.group.position.z = nextZ * scale;
  } else {
    player.group.position.x = nextX;
    player.group.position.z = nextZ;
  }

  // Jump with cooldown
  if (jumpQueued && isGrounded && jumpCooldownTimer <= 0) {
    verticalVelocity = JUMP_VELOCITY;
    isGrounded = false;
    jumpCooldownTimer = JUMP_COOLDOWN;
  }
  jumpQueued = false;

  // Vertical physics against terrain height
  verticalVelocity -= GRAVITY * delta;
  player.group.position.y += verticalVelocity * delta;

  const groundY = getTerrainHeight(player.group.position.x, player.group.position.z);
  if (player.group.position.y <= groundY) {
    player.group.position.y = groundY;
    verticalVelocity = 0;
    isGrounded = true;
  }

  // Brief blink feedback while hurt-invulnerable (outside dash)
  player.group.visible =
    invulnTimer > 0 && !isDashing ? Math.floor(invulnTimer * 24) % 2 === 0 : true;

  const speedRatio = isDashing ? 1.45 : hasInput ? 1 : 0;
  return { speedRatio, isDashing, hasInput };
}

function updateCamera(delta) {
  const smoothFactor = 1 - Math.exp(-6.5 * delta);

  desiredCamPos.copy(player.group.position).add(CAMERA_OFFSET);
  camera.position.lerp(desiredCamPos, smoothFactor);

  desiredLookAt.set(
    player.group.position.x,
    player.group.position.y + CAMERA_LOOK_HEIGHT,
    player.group.position.z
  );
  cameraTarget.lerp(desiredLookAt, smoothFactor * 1.25);
  camera.lookAt(cameraTarget);
}

function handleCollectDna({ type, amount, heal }) {
  if (type in playerState.dna) {
    playerState.dna[type] += amount;
  }
  if (heal > 0) {
    playerState.hp = Math.min(playerState.maxHp, playerState.hp + heal);
  }
  updateHud();
}

function handlePlayerHit(damage, pushDir) {
  if (invulnTimer > 0) return;

  const reducedDamage = Math.max(1, Math.round(damage * (1 - player.stats.damageReduction)));
  playerState.hp = Math.max(0, playerState.hp - reducedDamage);
  invulnTimer = 0.65;
  playerKnockback.copy(pushDir).multiplyScalar(14);

  if (playerState.hp <= 0) {
    playerState.hp = playerState.maxHp;
    player.group.position.set(0, getTerrainHeight(0, 0), 0);
    playerKnockback.set(0, 0, 0);
    verticalVelocity = 0;
    isGrounded = true;
  }

  updateHud();
}

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.1);
  const elapsed = clock.elapsedTime;

  if (!evolutionUI.isOpen()) {
    const { speedRatio, isDashing, hasInput } = updatePlayer(delta);
    player.update(elapsed, delta, {
      speedRatio,
      isGrounded,
      verticalVelocity,
    });

    const baseAttack = isDashing ? 24 : 12;
    world.update(elapsed, delta, {
      position: player.group.position,
      isAttacking: isDashing || hasInput,
      attackDamage: baseAttack + player.stats.attackBonus,
      isInvulnerable: invulnTimer > 0 || isDashing,
      onCollectDna: handleCollectDna,
      onPlayerHit: handlePlayerHit,
    });
  } else {
    // Keep gentle idle breathing while paused in Cocoon
    player.update(elapsed, delta, {
      speedRatio: 0,
      isGrounded: true,
      verticalVelocity: 0,
    });
  }

  updateCamera(delta);
  renderer.render(scene, camera);
}

animate();
