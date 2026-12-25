import './style.css';
import * as THREE from 'three';
import { createWorld, getTerrainHeight } from './world.js';
import { GALAXY_PLANETS } from './galaxy.js';
import { createPlayer, lerpAngle } from './creature.js';
import { createBehaviorSystem, VECTOR_LABELS } from './behavior.js';
import { createAudioSystem } from './audio.js';
import {
  createEvolutionUI,
  createGameMenuUI,
  createNotificationFeed,
  createTradeUI,
  createWarpUI,
  createBestiaryUI,
  createContextualUI,
  createGalaxyUI,
  createLeaderUI,
  createStatusUI,
  createPauseUI,
} from './ui.js';

const SAVE_KEY = 'alien-evo-3d-save-v1';
const ARENA_RADIUS = 238;
const BASE_MOVE_SPEED = 12;
const BASE_DASH_SPEED = 26;
const DASH_DURATION = 0.22;
const DASH_COOLDOWN = 0.85;
const JUMP_VELOCITY = 11.5;
const GRAVITY = 28;
const JUMP_COOLDOWN = 0.45;
const BASE_MAX_HP = 100;
const CAMERA_LOOK_HEIGHT = 1.4;
const MIN_CAM_PITCH = 0.18; // ~10.3 deg
const MAX_CAM_PITCH = 1.3;  // ~74.5 deg
const MIN_CAM_DIST = 6;
const MAX_CAM_DIST = 28;

const container = document.getElementById('app') || document.body;
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  0.1,
  450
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
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// Lightweight procedural environment map via PMREMGenerator for metallic/crystal/slime reflections
const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
let currentEnvTarget = null;

function updateEnvironment(planet) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(planet.palette.atmosphere);
  const envHemi = new THREE.HemisphereLight(
    planet.palette.skyLight,
    planet.palette.groundBounce,
    1.6
  );
  envScene.add(envHemi);
  const envSun = new THREE.DirectionalLight(planet.palette.sunLight, 2.0);
  envSun.position.set(5, 10, 4);
  envScene.add(envSun);

  if (currentEnvTarget) currentEnvTarget.dispose();
  currentEnvTarget = pmremGenerator.fromScene(envScene, 0.04);
  scene.environment = currentEnvTarget.texture;
}

const world = createWorld(scene);
updateEnvironment(GALAXY_PLANETS[0]);
const player = createPlayer();
player.group.position.set(0, getTerrainHeight(0, 0), 0);
scene.add(player.group);

const cameraTarget = new THREE.Vector3(0, 1.5, 0);

// HUD elements
const hpValueEl = document.getElementById('hp-value');
const hpFillEl = document.getElementById('hp-fill');
const hpTrackEl = document.querySelector('.hp-track');
const modeBadgeEl = document.getElementById('mode-badge');
const lifePathBadgeEl = document.getElementById('lifepath-badge');
const behaviorBarsEl = document.getElementById('behavior-bars');
const activeTraitsEl = document.getElementById('active-traits-list');
const biomeBadgeEl = document.getElementById('biome-badge');
const squadBadgeEl = document.getElementById('squad-badge');
const interactPromptEl = document.getElementById('interact-prompt');
const warpPromptEl = document.getElementById('warp-prompt');
const radarPanelEl = document.getElementById('radar-panel');
const radarMarkersEl = document.getElementById('radar-markers');
const radarLegendEl = document.getElementById('radar-legend');
const skillPanelEl = document.getElementById('skill-panel');
const skillNameEl = document.getElementById('skill-name');
const skillStatusEl = document.getElementById('skill-status');
const skillFillEl = document.getElementById('skill-fill');
const dnaBasicEl = document.getElementById('dna-basic');
const dnaChitinEl = document.getElementById('dna-chitin');
const dnaPredatorEl = document.getElementById('dna-predator');

const notifications = createNotificationFeed();
const audio = createAudioSystem();

// Unlock Web Audio on first user interaction
window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', () => audio.unlock());

// Bind BGM & SFX volume/mute controls
const muteBgmBtn = document.getElementById('btn-mute-bgm');
const volBgmSlider = document.getElementById('vol-bgm');
const muteSfxBtn = document.getElementById('btn-mute-sfx');
const volSfxSlider = document.getElementById('vol-sfx');
const pauseBtnEl = document.getElementById('btn-pause');
const pauseMuteBgmBtn = document.getElementById('pause-mute-bgm');
const pauseVolBgmSlider = document.getElementById('pause-vol-bgm');
const pauseMuteSfxBtn = document.getElementById('pause-mute-sfx');
const pauseVolSfxSlider = document.getElementById('pause-vol-sfx');

function syncAudioUI() {
  const s = audio.getSettings();
  for (const btn of [muteBgmBtn, pauseMuteBgmBtn]) {
    if (!btn) continue;
    btn.textContent = s.bgmMuted ? '♪ OFF' : '♪ BGM';
    btn.classList.toggle('is-muted', s.bgmMuted);
  }
  for (const sl of [volBgmSlider, pauseVolBgmSlider]) {
    if (sl) sl.value = s.bgmVolume;
  }
  for (const btn of [muteSfxBtn, pauseMuteSfxBtn]) {
    if (!btn) continue;
    btn.textContent = s.sfxMuted ? 'SFX OFF' : 'SFX';
    btn.classList.toggle('is-muted', s.sfxMuted);
  }
  for (const sl of [volSfxSlider, pauseVolSfxSlider]) {
    if (sl) sl.value = s.sfxVolume;
  }
}
syncAudioUI();

for (const btn of [muteBgmBtn, pauseMuteBgmBtn]) {
  if (!btn) continue;
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.toggleBgmMute();
    syncAudioUI();
  });
}
for (const sl of [volBgmSlider, pauseVolBgmSlider]) {
  if (!sl) continue;
  sl.addEventListener('input', (e) => {
    audio.unlock();
    audio.setBgmVolume(e.target.value);
    syncAudioUI();
  });
}
for (const btn of [muteSfxBtn, pauseMuteSfxBtn]) {
  if (!btn) continue;
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.toggleSfxMute();
    syncAudioUI();
  });
}
for (const sl of [volSfxSlider, pauseVolSfxSlider]) {
  if (!sl) continue;
  sl.addEventListener('input', (e) => {
    audio.unlock();
    audio.setSfxVolume(e.target.value);
    syncAudioUI();
  });
}

const playerState = {
  mode: 'normal',
  hp: BASE_MAX_HP,
  maxHp: BASE_MAX_HP,
  biomeIndex: 0,
  conqueredPlanets: 0,
  currentPlanetConquered: false,
  biomassCores: 0,
  planetStatuses: {},
  dna: {
    basic: 0,
    chitin: 0,
    predator: 0,
  },
  reputation: {
    raiderKills: 0,
    merchantAttacks: 0,
    colonyTrades: 0,
  },
  discoveredSpecies: {},
  geneBank: {},
  signatureBonuses: {
    attack: 0,
    maxHp: 0,
    speed: 0,
  },
};

function isWarpGateUnlocked() {
  const splicedCount =
    Object.values(player.splicedGenes).filter(Boolean).length +
    player.attachments.length;
  return (
    splicedCount >= 2 ||
    playerState.biomassCores >= 1 ||
    playerState.dna.predator >= 6
  );
}

const behavior = createBehaviorSystem();

function addBehavior(key, amount) {
  const prevTitle = behavior.computeDynamicTitle().title;
  const scaled =
    (key === 'diplomacy' || key === 'commerce') && player.stats.diplomacyMultiplier > 1
      ? Math.round(amount * player.stats.diplomacyMultiplier)
      : amount;
  behavior.addVector(key, scaled);
  const next = behavior.computeDynamicTitle();
  if (next.title !== prevTitle) {
    notifications.push(`GELAR BARU: ${next.title}`, 'chitin');
  }
}

let gamePhase = 'menu'; // 'menu' | 'playing' | 'respawn' | 'gameover'

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.dna) return null;
    return {
      mode: parsed.mode === 'hardcore' ? 'hardcore' : 'normal',
      biomeIndex: Number(parsed.biomeIndex) || 0,
      conqueredPlanets: Number(parsed.conqueredPlanets) || 0,
      currentPlanetConquered: Boolean(parsed.currentPlanetConquered),
      biomassCores: Number(parsed.biomassCores) || 0,
      planetStatuses: parsed.planetStatuses || {},
      dna: {
        basic: Number(parsed.dna.basic) || 0,
        chitin: Number(parsed.dna.chitin) || 0,
        predator: Number(parsed.dna.predator) || 0,
      },
      reputation: parsed.reputation || {},
      behaviorVectors: parsed.behaviorVectors || {},
      dynamicTitle: parsed.dynamicTitle || '',
      discoveredSpecies: parsed.discoveredSpecies || {},
      geneBank: parsed.geneBank || {},
      splicedGenes: parsed.splicedGenes || {},
      attachments: Array.isArray(parsed.attachments) ? parsed.attachments : [],
    };
  } catch {
    return null;
  }
}

function writeSave() {
  if (gamePhase !== 'playing' && gamePhase !== 'respawn') return;
  try {
    const payload = {
      mode: playerState.mode,
      biomeIndex: playerState.biomeIndex,
      conqueredPlanets: playerState.conqueredPlanets,
      currentPlanetConquered: playerState.currentPlanetConquered,
      biomassCores: playerState.biomassCores,
      planetStatuses: { ...playerState.planetStatuses },
      dna: { ...playerState.dna },
      reputation: { ...playerState.reputation },
      behaviorVectors: { ...behavior.vectors },
      dynamicTitle: behavior.computeDynamicTitle().title,
      discoveredSpecies: { ...playerState.discoveredSpecies },
      geneBank: { ...playerState.geneBank },
      splicedGenes: { ...player.splicedGenes },
      attachments: player.attachments.map((a) => ({
        ...a,
        position: [...a.position],
        rotation: [...a.rotation],
      })),
      signatureBonuses: { ...playerState.signatureBonuses },
      updatedAt: Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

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
  if (modeBadgeEl) {
    const isHardcore = playerState.mode === 'hardcore';
    modeBadgeEl.textContent = isHardcore ? 'HARDCORE' : 'NORMAL';
    modeBadgeEl.classList.toggle('is-hardcore', isHardcore);
  }

  if (dnaBasicEl) dnaBasicEl.textContent = String(playerState.dna.basic);
  if (dnaChitinEl) dnaChitinEl.textContent = String(playerState.dna.chitin);
  if (dnaPredatorEl) dnaPredatorEl.textContent = String(playerState.dna.predator);

  const life = behavior.computeDynamicTitle();
  if (lifePathBadgeEl) {
    lifePathBadgeEl.textContent = life.title;
    lifePathBadgeEl.className = 'lifepath-badge';
    if (life.cls) lifePathBadgeEl.classList.add(life.cls);
  }
  if (activeTraitsEl) {
    const activeTraits = [
      ...Object.values(player.splicedGenes).filter(Boolean),
      ...player.attachments,
    ].map((g) => g.traitName).filter(Boolean);
    const uniqueTraits = [...new Set(activeTraits)];
    activeTraitsEl.textContent =
      uniqueTraits.length > 0
        ? `Trait Aktif: ${uniqueTraits.join(' · ')}`
        : 'Trait Aktif: Belum ada bagian terpasang';
  }
  if (behaviorBarsEl) {
    behaviorBarsEl.innerHTML = '';
    for (const [key, label] of Object.entries(VECTOR_LABELS)) {
      const val = Math.round(behavior.vectors[key] || 0);
      const pct = Math.min(100, val);
      const row = document.createElement('div');
      row.className = 'behavior-row';
      row.innerHTML = `
        <div class="behavior-row-head">
          <span>${label}</span>
          <span>${val}</span>
        </div>
        <div class="behavior-track">
          <div class="behavior-fill is-${key}" style="width: ${pct}%"></div>
        </div>
      `;
      behaviorBarsEl.appendChild(row);
    }
  }
  if (biomeBadgeEl) {
    const planet = GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length];
    const st = playerState.planetStatuses[planet.id] || planet.defaultStatus;
    biomeBadgeEl.textContent = `${planet.name} [${st.toUpperCase()}]`;
  }
  if (squadBadgeEl) {
    const sq = world.getSquadStats();
    squadBadgeEl.textContent = `${sq.count} SQD (${sq.totalPower})`;
  }
  if (skillPanelEl && skillNameEl) {
    skillPanelEl.hidden = false;
    skillNameEl.textContent = `[F] ${life.skillName}`;
  }
}

function updateRadar() {
  if (!radarPanelEl || !radarMarkersEl || !radarLegendEl) return;
  const targets = world.getRadarTargets(player.group.position);
  radarMarkersEl.innerHTML = '';

  const px = player.group.position.x;
  const pz = player.group.position.z;
  const radarRange = 140;
  const dialRadius = 34;
  const legendParts = [];

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const dx = t.x - px;
    const dz = t.z - pz;
    const dist = Math.hypot(dx, dz);
    const clampedDist = Math.min(dist, radarRange);
    const ratio = dist > 0.01 ? clampedDist / radarRange : 0;
    const angle = Math.atan2(dx, dz);

    // Map world +X right, -Z up on 86px radar dial
    const mx = 43 + Math.sin(angle) * ratio * dialRadius;
    const my = 43 - Math.cos(angle) * ratio * dialRadius;

    const dot = document.createElement('div');
    dot.className = 'radar-dot';
    dot.textContent = t.label;
    dot.style.backgroundColor = t.color;
    dot.style.left = `${mx}px`;
    dot.style.top = `${my}px`;
    radarMarkersEl.appendChild(dot);

    legendParts.push(`${t.label}:${Math.round(dist)}m`);
  }

  radarLegendEl.textContent = legendParts.join(' · ');
}

function updateSkillHud() {
  const life = behavior.computeDynamicTitle();
  if (!skillStatusEl || !skillFillEl) return;

  if (skillCooldownTimer <= 0) {
    skillStatusEl.textContent = 'SIAP';
    skillStatusEl.classList.remove('is-cooldown');
    skillFillEl.style.width = '100%';
  } else {
    skillStatusEl.textContent = `${skillCooldownTimer.toFixed(1)}s`;
    skillStatusEl.classList.add('is-cooldown');
    const ratio = Math.max(0, Math.min(1, 1 - skillCooldownTimer / life.skillCooldown));
    skillFillEl.style.width = `${ratio * 100}%`;
  }
}

const evolutionUI = createEvolutionUI({
  player,
  playerState,
  baseMaxHp: BASE_MAX_HP,
  onHudUpdate: updateHud,
  onSave: writeSave,
  onSfx: (name) => audio.playSfx(name),
});

const statusUI = createStatusUI({
  onSfx: (name) => audio.playSfx(name),
});

const pauseUI = createPauseUI({
  onSfx: (name) => audio.playSfx(name),
  onResume: () => {
    keys.clear();
  },
  onSaveAndExit: () => {
    writeSave();
    evolutionUI.close();
    tradeUI.close();
    warpUI.close();
    bestiaryUI.close();
    contextUI.close();
    galaxyUI.close();
    leaderUI.close();
    statusUI.close();
    keys.clear();
    gamePhase = 'menu';
    menuUI.showMainMenu(loadSave());
  },
});

const tradeUI = createTradeUI({
  playerState,
  onHudUpdate: updateHud,
  onSave: writeSave,
  onTradeComplete: (itemName) => {
    playerState.reputation.colonyTrades += 1;
    if (itemName === 'Biomass Core') {
      playerState.biomassCores += 1;
    }
    addBehavior('commerce', 12);
    addBehavior('diplomacy', 6);
    audio.playSfx('trade');
    notifications.push(`BARTER: ${itemName.toUpperCase()}`, 'basic');
  },
});

function travelToPlanet(nextIndex) {
  playerState.biomeIndex = nextIndex % GALAXY_PLANETS.length;
  const planet = GALAXY_PLANETS[playerState.biomeIndex];
  const st = playerState.planetStatuses[planet.id] || planet.defaultStatus;
  world.applyPlanet(playerState.biomeIndex, st);
  updateEnvironment(planet);
  audio.setBiome(planet.civilization);
  audio.playSfx('warp');
  playerState.currentPlanetConquered = st.startsWith('Dikuasai') || st.startsWith('Sekutu');
  resetPlayerPositionAndVelocity();
  snapCameraToPlayer();
  addBehavior('exploration', 16);
  notifications.push(`MENDARAT DI ${planet.name.toUpperCase()}!`, 'chitin');
  updateHud();
  writeSave();
}

const bestiaryUI = createBestiaryUI({
  getCatalog: () => world.getSpeciesCatalog(),
  getDiscoveredMap: () => playerState.discoveredSpecies,
  getBiomeName: () => GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length].name,
});

const galaxyUI = createGalaxyUI({
  getCurrentPlanetIndex: () => playerState.biomeIndex,
  getPlanetStatuses: () => playerState.planetStatuses,
  getDiscoveredMap: () => playerState.discoveredSpecies,
  canAlly: () => behavior.vectors.diplomacy >= 12 || behavior.vectors.commerce >= 12,
  onTravelToPlanet: travelToPlanet,
  onAllyPlanet: (planetId) => {
    playerState.planetStatuses[planetId] = 'Sekutu';
    addBehavior('diplomacy', 10);
    addBehavior('leadership', 6);
    notifications.push('ALIANSI PLANET TERBENTUK!', 'basic');
    updateHud();
    writeSave();
  },
});

const contextUI = createContextualUI({
  onPersuade: (target) => {
    const totalMut = Object.values(player.mutationLevels).reduce((a, b) => a + b, 0);
    const canPersuade =
      behavior.vectors.diplomacy >= 6 ||
      totalMut >= 4 ||
      !target.isFierce;

    if (canPersuade && world.recruitEnemy(target.enemy)) {
      addBehavior('diplomacy', 10);
      addBehavior('leadership', 8);
      audio.playSfx('recruit');
      notifications.push(`REKRUT BERHASIL: ${target.name.toUpperCase()}!`, 'basic');
    } else {
      target.enemy.aiTrait = 'aggressive';
      notifications.push(`${target.name.toUpperCase()} MENOLAK & MENYERANG!`, 'damage');
    }
    updateHud();
    writeSave();
  },
  onIntimidate: (target) => {
    const totalMut = Object.values(player.mutationLevels).reduce((a, b) => a + b, 0);
    const playerPower = player.stats.attackBonus + totalMut * 4;
    const canIntimidate = target.isWounded || playerPower >= target.maxHp * 0.45;

    if (canIntimidate && world.recruitEnemy(target.enemy)) {
      addBehavior('notoriety', 10);
      addBehavior('leadership', 8);
      audio.playSfx('recruit');
      notifications.push(`TUNDUK: ${target.name.toUpperCase()} MASUK SQUAD!`, 'chitin');
    } else {
      target.enemy.aiTrait = 'aggressive';
      notifications.push(`INTIMIDASI GAGAL! ${target.name.toUpperCase()} MARAH!`, 'damage');
    }
    updateHud();
    writeSave();
  },
  onTrade: () => {
    tradeUI.open();
  },
  onAttack: (target) => {
    addBehavior('aggression', 6);
    if (!target.isFierce) {
      addBehavior('notoriety', 12);
    }
    if (target.isMerchant) {
      handleReputationEvent('attack_merchant');
    } else {
      target.enemy.aiTrait = 'aggressive';
    }
    const strike = 18 + player.stats.attackBonus + playerState.signatureBonuses.attack;
    target.enemy.hp -= strike;
    target.enemy.flashTimer = 0.16;
    notifications.push(`SERANG ${target.name.toUpperCase()} (-${strike} HP)`, 'damage');
    updateHud();
    writeSave();
  },
});

const warpUI = createWarpUI({
  onTravelNextBiome: () => {
    travelToPlanet((playerState.biomeIndex + 1) % GALAXY_PLANETS.length);
  },
  onOpenGalaxyMap: () => {
    galaxyUI.open();
  },
});

function setCurrentPlanetStatus(statusText) {
  const planet = GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length];
  playerState.planetStatuses[planet.id] = statusText;
  playerState.currentPlanetConquered = true;
  playerState.conqueredPlanets = Object.values(playerState.planetStatuses).filter(
    (s) => s.startsWith('Dikuasai') || s.startsWith('Sekutu')
  ).length;
}

const leaderUI = createLeaderUI({
  onFightLeader: (leader, isWounded) => {
    if (isWounded) {
      leader.hp = 0;
      leader.active = false;
      leader.group.visible = false;
      world.pacifyLeader();
      setCurrentPlanetStatus('Dikuasai (Paksa)');
      addBehavior('aggression', 10);
      addBehavior('leadership', 10);
      notifications.push('PLANET DIKUASAI (PAKSA)!', 'chitin');
      updateHud();
      writeSave();
    } else {
      world.provokeLeader();
      addBehavior('aggression', 6);
      notifications.push(`${leader.leaderName.toUpperCase()} MENYERANG!`, 'damage');
      updateHud();
    }
  },
  onIntimidateLeader: (leader, canIntimidate) => {
    if (canIntimidate) {
      world.pacifyLeader();
      setCurrentPlanetStatus('Dikuasai (Intimidasi)');
      addBehavior('notoriety', 15);
      addBehavior('leadership', 15);
      notifications.push('PEMIMPIN TUNDUK! DIKUASAI (INTIMIDASI)', 'chitin');
      updateHud();
      writeSave();
    } else {
      world.provokeLeader();
      notifications.push('INTIMIDASI GAGAL! PERTARUNGAN DIMULAI!', 'damage');
    }
  },
  onNegotiateLeader: (leader, highRep) => {
    if (!highRep) {
      if (playerState.biomassCores >= 1) {
        playerState.biomassCores -= 1;
      } else if (playerState.dna.predator >= 4) {
        playerState.dna.predator -= 4;
      } else {
        return;
      }
    }
    world.pacifyLeader();
    setCurrentPlanetStatus('Sekutu (Diplomasi)');
    addBehavior('diplomacy', 15);
    addBehavior('commerce', 10);
    notifications.push('ALIANSI TERBENTUK! SEKUTU (DIPLOMASI)', 'basic');
    updateHud();
    writeSave();
  },
});

// Movement & combat state
const keys = new Set();
let jumpQueued = false;
let dashQueued = false;
let skillQueued = false;

const moveDir = new THREE.Vector3();
const dashDir = new THREE.Vector3(0, 0, 1);
const pounceDir = new THREE.Vector3(0, 0, 1);
const playerKnockback = new THREE.Vector3();
const desiredCamPos = new THREE.Vector3();
const desiredLookAt = new THREE.Vector3();

let verticalVelocity = 0;
let isGrounded = true;
let jumpCooldownTimer = 0;
let dashTimer = 0;
let dashCooldownTimer = 0;
let pounceTimer = 0;
let skillCooldownTimer = 0;
let invulnTimer = 0;
let facingAngle = 0;
let camYaw = 0;
let camPitch = 0.56;
let camDistance = 20;
let isOrbitDragging = false;
let lastOrbitX = 0;
let lastOrbitY = 0;

function isCameraControlActive() {
  return (
    gamePhase === 'playing' &&
    !evolutionUI.isOpen() &&
    !tradeUI.isOpen() &&
    !warpUI.isOpen() &&
    !bestiaryUI.isOpen() &&
    !contextUI.isOpen() &&
    !galaxyUI.isOpen() &&
    !leaderUI.isOpen() &&
    !statusUI.isOpen() &&
    !pauseUI.isOpen()
  );
}

renderer.domElement.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (!isCameraControlActive()) return;
  if (e.button === 0 || e.button === 2) {
    isOrbitDragging = true;
    lastOrbitX = e.clientX;
    lastOrbitY = e.clientY;
  }
});

window.addEventListener('mousemove', (e) => {
  if (!isOrbitDragging || !isCameraControlActive()) {
    if (!isCameraControlActive()) isOrbitDragging = false;
    return;
  }
  const dx = e.clientX - lastOrbitX;
  const dy = e.clientY - lastOrbitY;
  lastOrbitX = e.clientX;
  lastOrbitY = e.clientY;
  camYaw -= dx * 0.007;
  camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.006, MIN_CAM_PITCH, MAX_CAM_PITCH);
});

window.addEventListener('mouseup', () => {
  isOrbitDragging = false;
});

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    if (!isCameraControlActive()) return;
    e.preventDefault();
    camDistance = THREE.MathUtils.clamp(
      camDistance + e.deltaY * 0.015,
      MIN_CAM_DIST,
      MAX_CAM_DIST
    );
  },
  { passive: false }
);

function resetPlayerPositionAndVelocity() {
  player.group.position.set(0, getTerrainHeight(0, 0), 0);
  player.group.visible = true;
  playerKnockback.set(0, 0, 0);
  verticalVelocity = 0;
  isGrounded = true;
  dashTimer = 0;
  pounceTimer = 0;
  invulnTimer = 1.0;
  keys.clear();
  jumpQueued = false;
  dashQueued = false;
  skillQueued = false;
}

function snapCameraToPlayer() {
  cameraTarget.set(
    player.group.position.x,
    player.group.position.y + CAMERA_LOOK_HEIGHT,
    player.group.position.z
  );
  const horiz = Math.cos(camPitch) * camDistance;
  camera.position.set(
    cameraTarget.x + Math.sin(camYaw) * horiz,
    cameraTarget.y + Math.sin(camPitch) * camDistance,
    cameraTarget.z + Math.cos(camYaw) * horiz
  );
  camera.lookAt(cameraTarget);
}

function startNewRun(mode) {
  playerState.mode = mode;
  playerState.biomeIndex = 0;
  playerState.conqueredPlanets = 0;
  playerState.currentPlanetConquered = false;
  playerState.biomassCores = 0;
  playerState.planetStatuses = {};
  playerState.dna.basic = 0;
  playerState.dna.chitin = 0;
  playerState.dna.predator = 0;
  playerState.reputation.raiderKills = 0;
  playerState.reputation.merchantAttacks = 0;
  playerState.reputation.colonyTrades = 0;
  playerState.discoveredSpecies = {};
  playerState.geneBank = {};
  playerState.signatureBonuses = { attack: 0, maxHp: 0, speed: 0 };
  behavior.setVectors({});

  world.applyPlanet(0, null);
  updateEnvironment(GALAXY_PLANETS[0]);
  audio.setBiome(GALAXY_PLANETS[0].civilization);
  audio.playSfx('ui_click');
  for (const slot of Object.keys(player.splicedGenes)) {
    player.applyGeneSplice(slot, null);
  }
  player.setAttachments([]);
  skillCooldownTimer = 0;

  playerState.maxHp = BASE_MAX_HP;
  playerState.hp = BASE_MAX_HP;
  resetPlayerPositionAndVelocity();
  snapCameraToPlayer();

  gamePhase = 'playing';
  evolutionUI.close();
  tradeUI.close();
  warpUI.close();
  bestiaryUI.close();
  galaxyUI.close();
  statusUI.close();
  pauseUI.close();
  menuUI.showGameplay();
  updateHud();
  writeSave();
}

function continueSavedRun() {
  const saved = loadSave();
  if (!saved) {
    startNewRun('normal');
    return;
  }

  playerState.mode = saved.mode === 'hardcore' ? 'hardcore' : 'normal';
  playerState.biomeIndex = Number(saved.biomeIndex) || 0;
  playerState.conqueredPlanets = Number(saved.conqueredPlanets) || 0;
  playerState.currentPlanetConquered = Boolean(saved.currentPlanetConquered);
  playerState.biomassCores = Number(saved.biomassCores) || 0;
  playerState.planetStatuses = { ...(saved.planetStatuses || {}) };
  playerState.dna.basic = Number(saved.dna.basic) || 0;
  playerState.dna.chitin = Number(saved.dna.chitin) || 0;
  playerState.dna.predator = Number(saved.dna.predator) || 0;
  const rep = saved.reputation || {};
  playerState.reputation.raiderKills = Number(rep.raiderKills) || 0;
  playerState.reputation.merchantAttacks = Number(rep.merchantAttacks) || 0;
  playerState.reputation.colonyTrades = Number(rep.colonyTrades) || 0;
  playerState.discoveredSpecies = { ...(saved.discoveredSpecies || {}) };
  playerState.geneBank = { ...(saved.geneBank || {}) };
  const sig = saved.signatureBonuses || {};
  playerState.signatureBonuses = {
    attack: Number(sig.attack) || 0,
    maxHp: Number(sig.maxHp) || 0,
    speed: Number(sig.speed) || 0,
  };
  behavior.setVectors(saved.behaviorVectors || {});

  const startPlanet = GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length];
  const startStatus = playerState.planetStatuses[startPlanet.id] || startPlanet.defaultStatus;
  world.applyPlanet(playerState.biomeIndex, startStatus);
  updateEnvironment(startPlanet);
  audio.setBiome(startPlanet.civilization);
  audio.playSfx('ui_click');
  const savedSplices = saved.splicedGenes || {};
  for (const slot of Object.keys(player.splicedGenes)) {
    player.applyGeneSplice(slot, savedSplices[slot] || null);
  }
  player.setAttachments(saved.attachments || []);
  skillCooldownTimer = 0;

  playerState.maxHp = BASE_MAX_HP + player.stats.maxHpBonus + playerState.signatureBonuses.maxHp;
  playerState.hp = playerState.maxHp;
  resetPlayerPositionAndVelocity();
  snapCameraToPlayer();

  gamePhase = 'playing';
  evolutionUI.close();
  tradeUI.close();
  warpUI.close();
  bestiaryUI.close();
  galaxyUI.close();
  statusUI.close();
  pauseUI.close();
  menuUI.showGameplay();
  updateHud();
}

function handleNormalRespawn() {
  playerState.dna.basic = Math.floor(playerState.dna.basic * 0.5);
  playerState.dna.chitin = Math.floor(playerState.dna.chitin * 0.5);
  playerState.dna.predator = Math.floor(playerState.dna.predator * 0.5);
  playerState.hp = playerState.maxHp;

  resetPlayerPositionAndVelocity();
  snapCameraToPlayer();
  gamePhase = 'playing';
  menuUI.showGameplay();
  updateHud();
  writeSave();
  notifications.push('BANGKIT KEMBALI (-50% DNA)', 'chitin');
}

function handleHardcoreRestart() {
  clearSave();
  gamePhase = 'menu';
  menuUI.showMainMenu(null);
}

const menuUI = createGameMenuUI({
  onContinue: continueSavedRun,
  onStartNormal: () => startNewRun('normal'),
  onStartHardcore: () => startNewRun('hardcore'),
  onResetSave: () => {
    clearSave();
    menuUI.showMainMenu(null);
  },
  onRespawn: handleNormalRespawn,
  onRestartFromZero: handleHardcoreRestart,
});

// Initialize on Main Menu
menuUI.showMainMenu(loadSave());

// Input handlers
window.addEventListener('keydown', (event) => {
  if (gamePhase !== 'playing') return;

  if (event.code === 'Escape' && !event.repeat) {
    event.preventDefault();
    keys.clear();
    if (
      evolutionUI.isOpen() ||
      tradeUI.isOpen() ||
      warpUI.isOpen() ||
      bestiaryUI.isOpen() ||
      contextUI.isOpen() ||
      galaxyUI.isOpen() ||
      leaderUI.isOpen() ||
      statusUI.isOpen()
    ) {
      evolutionUI.close();
      tradeUI.close();
      warpUI.close();
      bestiaryUI.close();
      contextUI.close();
      galaxyUI.close();
      leaderUI.close();
      statusUI.close();
      return;
    }
    pauseUI.toggle();
    return;
  }

  if (event.code === 'KeyP' && !event.repeat) {
    if (
      !evolutionUI.isOpen() &&
      !tradeUI.isOpen() &&
      !warpUI.isOpen() &&
      !bestiaryUI.isOpen() &&
      !contextUI.isOpen() &&
      !galaxyUI.isOpen() &&
      !leaderUI.isOpen() &&
      !statusUI.isOpen()
    ) {
      event.preventDefault();
      keys.clear();
      pauseUI.toggle();
      return;
    }
  }

  if (pauseUI.isOpen()) return;

  if (event.code === 'KeyE' && !event.repeat) {
    event.preventDefault();
    keys.clear();
    tradeUI.close();
    warpUI.close();
    bestiaryUI.close();
    contextUI.close();
    galaxyUI.close();
    leaderUI.close();
    statusUI.close();
    evolutionUI.toggle();
    return;
  }

  if (event.code === 'KeyB' && !event.repeat) {
    event.preventDefault();
    keys.clear();
    evolutionUI.close();
    tradeUI.close();
    warpUI.close();
    contextUI.close();
    galaxyUI.close();
    leaderUI.close();
    statusUI.close();
    bestiaryUI.toggle();
    return;
  }

  if (event.code === 'KeyM' && !event.repeat) {
    event.preventDefault();
    keys.clear();
    evolutionUI.close();
    tradeUI.close();
    warpUI.close();
    bestiaryUI.close();
    contextUI.close();
    leaderUI.close();
    statusUI.close();
    galaxyUI.toggle();
    return;
  }

  if ((event.code === 'KeyC' || event.code === 'Tab') && !event.repeat) {
    event.preventDefault();
    keys.clear();
    evolutionUI.close();
    tradeUI.close();
    warpUI.close();
    bestiaryUI.close();
    contextUI.close();
    galaxyUI.close();
    leaderUI.close();
    statusUI.toggle();
    return;
  }

  if (event.code === 'KeyG' && !event.repeat) {
    if (tradeUI.isOpen() || contextUI.isOpen() || leaderUI.isOpen()) {
      event.preventDefault();
      tradeUI.close();
      contextUI.close();
      leaderUI.close();
      return;
    }
    if (!evolutionUI.isOpen() && !warpUI.isOpen() && !bestiaryUI.isOpen() && !galaxyUI.isOpen()) {
      const nearbyLeader = world.getNearbyLeader(player.group.position);
      if (nearbyLeader) {
        event.preventDefault();
        keys.clear();
        const totalMut = Object.values(player.mutationLevels).reduce((a, b) => a + b, 0);
        const sq = world.getSquadStats();
        const playerPower = sq.totalPower + 20 + player.stats.attackBonus + totalMut * 4;
        leaderUI.open({
          leader: nearbyLeader,
          planet: GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length],
          playerPower,
          playerState,
          vectors: behavior.vectors,
        });
        return;
      }

      const target = world.getNearestInteractable(player.group.position);
      if (target) {
        event.preventDefault();
        keys.clear();
        contextUI.open(target);
        return;
      }
      if (
        playerState.reputation.merchantAttacks === 0 &&
        world.isNearMerchantCamp(player.group.position)
      ) {
        event.preventDefault();
        keys.clear();
        tradeUI.open();
        return;
      }
    }
  }

  if (event.code === 'KeyH' && !event.repeat) {
    if (warpUI.isOpen()) {
      event.preventDefault();
      warpUI.close();
      return;
    }
    if (
      !evolutionUI.isOpen() &&
      !tradeUI.isOpen() &&
      isWarpGateUnlocked() &&
      world.isNearWarpGate(player.group.position)
    ) {
      event.preventDefault();
      keys.clear();
      const planet = GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length];
      warpUI.open({
        biomeName: planet.name,
        conqueredCount: playerState.conqueredPlanets,
        isCurrentConquered: playerState.currentPlanetConquered,
      });
      return;
    }
  }

  if (
    evolutionUI.isOpen() ||
    tradeUI.isOpen() ||
    warpUI.isOpen() ||
    bestiaryUI.isOpen() ||
    contextUI.isOpen() ||
    galaxyUI.isOpen() ||
    leaderUI.isOpen() ||
    statusUI.isOpen() ||
    pauseUI.isOpen()
  ) {
    return;
  }

  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) jumpQueued = true;
  }
  if ((event.code === 'ShiftLeft' || event.code === 'ShiftRight') && !event.repeat) {
    dashQueued = true;
  }
  if (event.code === 'KeyF' && !event.repeat) {
    skillQueued = true;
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
  isOrbitDragging = false;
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

const clock = new THREE.Clock();

function updatePlayer(delta) {
  if (jumpCooldownTimer > 0) jumpCooldownTimer = Math.max(0, jumpCooldownTimer - delta);
  if (dashCooldownTimer > 0) dashCooldownTimer = Math.max(0, dashCooldownTimer - delta);
  if (dashTimer > 0) dashTimer = Math.max(0, dashTimer - delta);
  if (pounceTimer > 0) pounceTimer = Math.max(0, pounceTimer - delta);
  if (skillCooldownTimer > 0) skillCooldownTimer = Math.max(0, skillCooldownTimer - delta);
  if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - delta);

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

  // Camera-relative movement on XZ plane using camYaw
  const forwardX = -Math.sin(camYaw);
  const forwardZ = -Math.cos(camYaw);
  const rightX = Math.cos(camYaw);
  const rightZ = -Math.sin(camYaw);
  const forwardAmt = -inputZ;
  const rightAmt = inputX;

  moveDir.set(
    forwardX * forwardAmt + rightX * rightAmt,
    0,
    forwardZ * forwardAmt + rightZ * rightAmt
  );
  const hasInput = moveDir.lengthSq() > 0;
  if (hasInput) {
    moveDir.normalize();
    const targetAngle = Math.atan2(moveDir.x, moveDir.z);
    facingAngle = lerpAngle(facingAngle, targetAngle, 1 - Math.exp(-12 * delta));
    player.group.rotation.y = facingAngle;
  }

  if (dashQueued && dashCooldownTimer <= 0 && dashTimer <= 0) {
    dashTimer = DASH_DURATION;
    dashCooldownTimer = DASH_COOLDOWN;
    invulnTimer = Math.max(invulnTimer, DASH_DURATION + 0.12);
    audio.playSfx('dash');
    if (hasInput) {
      dashDir.copy(moveDir);
    } else {
      dashDir.set(Math.sin(facingAngle), 0, Math.cos(facingAngle)).normalize();
    }
  }
  dashQueued = false;

  // Trigger [F] Emergent Active Skill based on current Behavior Life Path
  if (skillQueued && skillCooldownTimer <= 0) {
    const life = behavior.computeDynamicTitle();
    skillCooldownTimer = life.skillCooldown;
    const forward = new THREE.Vector3(Math.sin(facingAngle), 0, Math.cos(facingAngle)).normalize();

    if (life.pathKey === 'predator') {
      pounceTimer = 0.28;
      invulnTimer = Math.max(invulnTimer, 0.36);
      pounceDir.copy(hasInput ? moveDir : forward);
      audio.playSfx('attack');
      notifications.push('POUNCE / BITE!', 'chitin');
    } else if (life.pathKey === 'commander') {
      world.summonBrood(player.group.position, 3, 14);
      addBehavior('leadership', 4);
      updateHud();
      audio.playSfx('recruit');
      notifications.push('3 BROOD DIPANGGIL!', 'basic');
    } else if (life.pathKey === 'explorer' || life.pathKey === 'outlaw') {
      const beamDamage = 48 + player.stats.attackBonus;
      const hits = world.triggerPlasmaBeam(
        player.group.position,
        forward,
        beamDamage,
        handleCollectDna
      );
      audio.playSfx('laser');
      notifications.push(
        hits > 0 ? `${life.skillName} (${hits} KENA)!` : `${life.skillName}!`,
        'basic'
      );
    } else if (life.pathKey === 'diplomat') {
      const healAmt = 35;
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + healAmt);
      updateHud();
      audio.playSfx('dna');
      notifications.push(`BIO-AURA HEAL (+${healAmt} HP)!`, 'basic');
    } else {
      // Wanderer default: Pulse Surge (short lunge + minor plasma wave)
      pounceTimer = 0.22;
      invulnTimer = Math.max(invulnTimer, 0.3);
      pounceDir.copy(hasInput ? moveDir : forward);
      audio.playSfx('dash');
      notifications.push('PULSE SURGE!', 'basic');
    }
  }
  skillQueued = false;

  const moveSpeed =
    BASE_MOVE_SPEED + player.stats.moveSpeedBonus + playerState.signatureBonuses.speed;
  const dashSpeed = BASE_DASH_SPEED + player.stats.dashSpeedBonus;
  const isPouncing = pounceTimer > 0;
  const isDashing = dashTimer > 0;
  const speedMultiplier = isGrounded ? 1 : 0.92;
  const activeVelX = isPouncing
    ? pounceDir.x * 36
    : isDashing
      ? dashDir.x * dashSpeed
      : moveDir.x * moveSpeed * speedMultiplier;
  const activeVelZ = isPouncing
    ? pounceDir.z * 36
    : isDashing
      ? dashDir.z * dashSpeed
      : moveDir.z * moveSpeed * speedMultiplier;

  const nextX = player.group.position.x + (activeVelX + playerKnockback.x) * delta;
  const nextZ = player.group.position.z + (activeVelZ + playerKnockback.z) * delta;
  playerKnockback.multiplyScalar(Math.exp(-10 * delta));

  const distFromCenter = Math.hypot(nextX, nextZ);
  if (distFromCenter > ARENA_RADIUS) {
    const scale = ARENA_RADIUS / distFromCenter;
    player.group.position.x = nextX * scale;
    player.group.position.z = nextZ * scale;
  } else {
    player.group.position.x = nextX;
    player.group.position.z = nextZ;
  }

  // Height-aware 3D collision & support surface lookup
  const groundY = world.resolveCollision(player.group.position, 0.85, 1.6);

  if (jumpQueued && isGrounded && jumpCooldownTimer <= 0) {
    verticalVelocity = JUMP_VELOCITY + player.stats.jumpBonus;
    isGrounded = false;
    jumpCooldownTimer = JUMP_COOLDOWN;
    audio.playSfx('jump');
  }
  jumpQueued = false;

  const planet = GALAXY_PLANETS[playerState.biomeIndex % GALAXY_PLANETS.length];
  const fallFactor = verticalVelocity < 0 ? player.stats.gravityScale : 1;
  verticalVelocity -= GRAVITY * planet.gravity * fallFactor * delta;
  player.group.position.y += verticalVelocity * delta;

  const wasGrounded = isGrounded;
  if (player.group.position.y <= groundY) {
    player.group.position.y = groundY;
    verticalVelocity = 0;
    isGrounded = true;
    if (!wasGrounded) audio.playSfx('land');
  } else {
    isGrounded = false;
  }

  player.group.visible =
    invulnTimer > 0 && !isDashing ? Math.floor(invulnTimer * 24) % 2 === 0 : true;

  const speedRatio = isPouncing ? 1.8 : isDashing ? 1.45 : hasInput ? 1 : 0;
  return { speedRatio, isDashing, isPouncing, hasInput };
}

function updateCamera(delta) {
  const smoothFactor = 1 - Math.exp(-8.0 * delta);

  desiredLookAt.set(
    player.group.position.x,
    player.group.position.y + CAMERA_LOOK_HEIGHT,
    player.group.position.z
  );
  cameraTarget.lerp(desiredLookAt, smoothFactor * 1.25);

  const horiz = Math.cos(camPitch) * camDistance;
  desiredCamPos.set(
    cameraTarget.x + Math.sin(camYaw) * horiz,
    cameraTarget.y + Math.sin(camPitch) * camDistance,
    cameraTarget.z + Math.cos(camYaw) * horiz
  );
  camera.position.lerp(desiredCamPos, smoothFactor);
  camera.lookAt(cameraTarget);
}

function handleCollectDna({ type, amount, heal }) {
  if (type in playerState.dna) {
    playerState.dna[type] += amount;
  }
  if (heal > 0) {
    playerState.hp = Math.min(playerState.maxHp, playerState.hp + heal);
  }

  const labelMap = {
    basic: `+${amount} DNA DASAR${heal > 0 ? ` (+${heal} HP)` : ''}`,
    chitin: `+${amount} DNA KITIN`,
    predator: `+${amount} DNA PREDATOR`,
  };
  notifications.push(labelMap[type] || `+${amount} DNA`, type === 'chitin' ? 'chitin' : 'basic');
  audio.playSfx('dna');

  updateHud();
  writeSave();
}

function handleDiscoverSpecies(species) {
  const prevCount = playerState.discoveredSpecies[species.id] || 0;
  playerState.discoveredSpecies[species.id] = prevCount + 1;

  if (species.gene && !playerState.geneBank[species.id]) {
    playerState.geneBank[species.id] = { ...species.gene };
    notifications.push(
      `GEN BARU: ${species.name.toUpperCase()} (${species.gene.partType.toUpperCase()})`,
      'basic'
    );
  }

  addBehavior('aggression', 3);

  if (prevCount === 0) {
    addBehavior('exploration', 8);
    const sig = species.signatureDna;
    if (sig.statKey === 'attack') playerState.signatureBonuses.attack += sig.statValue;
    else if (sig.statKey === 'speed') playerState.signatureBonuses.speed += sig.statValue;
    else if (sig.statKey === 'maxHp') {
      playerState.signatureBonuses.maxHp += sig.statValue;
      playerState.maxHp += sig.statValue;
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + sig.statValue);
    }
    notifications.push(
      `SPESIES BARU: ${species.name.toUpperCase()} (${sig.statBonusLabel})`,
      'chitin'
    );
  } else {
    addBehavior('exploration', 2);
  }
  updateHud();
  writeSave();
}

function handleReputationEvent(evt) {
  if (evt === 'attack_merchant') {
    if (playerState.reputation.merchantAttacks === 0) {
      notifications.push('KOLONI MENJADI MUSUH!', 'damage');
    }
    playerState.reputation.merchantAttacks += 1;
    addBehavior('notoriety', 18);
    addBehavior('aggression', 4);
  } else if (evt === 'kill_raider') {
    playerState.reputation.raiderKills += 1;
    addBehavior('aggression', 6);
  } else if (evt === 'kill_boss') {
    playerState.reputation.raiderKills += 2;
    addBehavior('aggression', 14);
    addBehavior('exploration', 4);
    notifications.push('ALPHA BOSS DIKALAHKAN!', 'chitin');
  } else if (evt === 'loot_artifact') {
    addBehavior('exploration', 5);
    notifications.push('ARTIFACT DNA LANGKA!', 'chitin');
  } else if (evt === 'conquer_leader_force') {
    setCurrentPlanetStatus('Dikuasai (Paksa)');
    addBehavior('aggression', 12);
    addBehavior('leadership', 12);
    notifications.push('PEMIMPIN DIKALAHKAN! DIKUASAI (PAKSA)', 'chitin');
  }

  updateHud();
  writeSave();
}

function handlePlayerHit(damage, pushDir) {
  if (invulnTimer > 0 || gamePhase !== 'playing') return;

  const reducedDamage = Math.max(1, Math.round(damage * (1 - player.stats.damageReduction)));
  playerState.hp = Math.max(0, playerState.hp - reducedDamage);
  invulnTimer = 0.65;
  playerKnockback.copy(pushDir).multiplyScalar(14);

  notifications.push(`-${reducedDamage} HP`, 'damage');
  notifications.flashDamage();
  audio.playSfx('hit');
  updateHud();

  if (playerState.hp <= 0) {
    evolutionUI.close();
    tradeUI.close();
    warpUI.close();
    bestiaryUI.close();
    contextUI.close();
    galaxyUI.close();
    keys.clear();
    if (playerState.mode === 'hardcore') {
      clearSave();
      gamePhase = 'gameover';
      menuUI.showGameOver();
    } else {
      gamePhase = 'respawn';
      menuUI.showRespawn();
    }
  }
}

let tributeTimer = 12;

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.1);
  const elapsed = clock.elapsedTime;

  if (gamePhase === 'menu') {
    if (radarPanelEl) radarPanelEl.hidden = true;
    if (skillPanelEl) skillPanelEl.hidden = true;
    if (pauseBtnEl) pauseBtnEl.hidden = true;
    // Slowly orbit camera over the live 3D arena
    const orbitAngle = elapsed * 0.14;
    camera.position.set(
      Math.cos(orbitAngle) * 28,
      14.5 + Math.sin(elapsed * 0.25) * 1.2,
      Math.sin(orbitAngle) * 28
    );
    camera.lookAt(0, 1.5, 0);
    world.update(elapsed, delta, null);
    player.update(elapsed, delta, { speedRatio: 0, isGrounded: true, verticalVelocity: 0 });
  } else if (
    gamePhase === 'playing' &&
    !evolutionUI.isOpen() &&
    !tradeUI.isOpen() &&
    !warpUI.isOpen() &&
    !bestiaryUI.isOpen() &&
    !contextUI.isOpen() &&
    !galaxyUI.isOpen() &&
    !leaderUI.isOpen() &&
    !statusUI.isOpen() &&
    !pauseUI.isOpen()
  ) {
    if (pauseBtnEl) pauseBtnEl.hidden = false;
    // Passive tribute from Dikuasai / Sekutu planets every 12 seconds
    tributeTimer -= delta;
    if (tributeTimer <= 0) {
      tributeTimer = 12;
      const ownedCount = Object.values(playerState.planetStatuses).filter(
        (s) => s.startsWith('Dikuasai') || s.startsWith('Sekutu')
      ).length;
      if (ownedCount > 0) {
        playerState.dna.basic += ownedCount;
        const bonusTier = Math.floor(ownedCount / 2);
        if (bonusTier > 0) {
          playerState.dna.chitin += bonusTier;
          playerState.dna.predator += bonusTier;
        }
        notifications.push(
          `UPETI PASIF (${ownedCount} PLANET): +${ownedCount} DASAR${bonusTier > 0 ? ` +${bonusTier} KITIN/PRED` : ''}`,
          'basic'
        );
        updateHud();
        writeSave();
      }
    }
    const { speedRatio, isDashing, isPouncing, hasInput } = updatePlayer(delta);
    player.update(elapsed, delta, {
      speedRatio,
      isGrounded,
      verticalVelocity,
    });

    const baseAttack = isPouncing ? 55 : isDashing ? 24 : 12;
    const attackDamage =
      baseAttack +
      player.stats.contactPoison +
      (player.stats.attackBonus + playerState.signatureBonuses.attack) *
        (isPouncing ? 1.5 : 1);

    const warpUnlocked = isWarpGateUnlocked();

    world.update(elapsed, delta, {
      position: player.group.position,
      isAttacking: isPouncing || isDashing || hasInput,
      attackDamage,
      isInvulnerable: invulnTimer > 0 || isDashing || isPouncing,
      isOutlaw: playerState.reputation.merchantAttacks > 0,
      warpUnlocked,
      onCollectDna: handleCollectDna,
      onPlayerHit: handlePlayerHit,
      onReputationEvent: handleReputationEvent,
      onDiscoverSpecies: handleDiscoverSpecies,
      onSfx: (name) => audio.playSfx(name),
      onPlayerHitEnemy: (dmg) => {
        audio.playSfx('attack');
        if (isPouncing) {
          const heal = Math.max(10, Math.round(dmg * 0.35));
          playerState.hp = Math.min(playerState.maxHp, playerState.hp + heal);
          notifications.push(`+${heal} HP LIFESTEAL`, 'basic');
          updateHud();
        }
      },
    });

    const nearbyLeader = world.getNearbyLeader(player.group.position);
    const nearestTarget = nearbyLeader ? null : world.getNearestInteractable(player.group.position);
    const showMerchantCamp =
      !nearbyLeader &&
      !nearestTarget &&
      playerState.reputation.merchantAttacks === 0 &&
      world.isNearMerchantCamp(player.group.position);
    const showWarpPrompt =
      !nearbyLeader &&
      !nearestTarget &&
      !showMerchantCamp &&
      warpUnlocked &&
      world.isNearWarpGate(player.group.position);

    if (interactPromptEl) {
      if (nearbyLeader) {
        interactPromptEl.textContent = `[G] HADAPI PEMIMPIN: ${nearbyLeader.leaderName.toUpperCase()}`;
        interactPromptEl.hidden = false;
      } else if (nearestTarget) {
        interactPromptEl.textContent = `[G] INTERAKSI: ${nearestTarget.name.toUpperCase()}${nearestTarget.isWounded ? ' (SEKARAT)' : ''}`;
        interactPromptEl.hidden = false;
      } else if (showMerchantCamp) {
        interactPromptEl.textContent = '[G] BERDAGANG DENGAN KOLONI PEDAGANG';
        interactPromptEl.hidden = false;
      } else {
        interactPromptEl.hidden = true;
      }
    }
    if (warpPromptEl) warpPromptEl.hidden = !showWarpPrompt;
    if (radarPanelEl) radarPanelEl.hidden = false;

    updateRadar();
    updateSkillHud();
    updateCamera(delta);
  } else {
    if (interactPromptEl) interactPromptEl.hidden = true;
    if (warpPromptEl) warpPromptEl.hidden = true;
    if (radarPanelEl) radarPanelEl.hidden = true;
    if (skillPanelEl && gamePhase !== 'playing') skillPanelEl.hidden = true;
    // Paused (Cocoon, Trade, Warp, Respawn, or Game Over)
    player.update(elapsed, delta, { speedRatio: 0, isGrounded: true, verticalVelocity: 0 });
    updateCamera(delta);
  }

  renderer.render(scene, camera);
}

animate();
