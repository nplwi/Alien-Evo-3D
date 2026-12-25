import * as THREE from 'three';
import { createPlayer } from './creature.js';
import { GALAXY_PLANETS, CIV_LABELS } from './galaxy.js';
import { generatePlanetSpecies } from './speciesGenerator.js';

const ATTACH_BIOMASS_COST = 2;

/**
 * Creates and manages the Spore-style Free-Form Creature Editor modal UI.
 */
export function createEvolutionUI({ player, playerState, baseMaxHp, onHudUpdate, onSave, onSfx }) {
  const modal = document.getElementById('cocoon-modal');
  const feedbackEl = document.getElementById('cocoon-feedback');
  const noteEl = document.getElementById('cocoon-stage2-note');
  const openBtn = document.getElementById('btn-cocoon');
  const closeBtn = document.getElementById('btn-cocoon-close');

  const canvas = document.getElementById('editor-canvas');
  const bankListEl = document.getElementById('editor-bank-list');
  const attachedListEl = document.getElementById('editor-attached-list');
  const inspectorEl = document.getElementById('editor-inspector');
  const inspectorNameEl = document.getElementById('inspector-name');
  const mirrorCheck = document.getElementById('att-mirror');
  const deleteBtn = document.getElementById('att-delete');
  const sliderPx = document.getElementById('att-px');
  const sliderPy = document.getElementById('att-py');
  const sliderPz = document.getElementById('att-pz');
  const sliderRx = document.getElementById('att-rx');
  const sliderRy = document.getElementById('att-ry');
  const sliderRz = document.getElementById('att-rz');
  const sliderScale = document.getElementById('att-scale');

  let open = false;
  let feedbackTimeout = null;
  let activeBrushGene = null;
  let selectedAttId = null;

  // Dedicated lightweight 3D preview scene for the Creature Editor
  let previewInit = false;
  let previewRenderer = null;
  let previewScene = null;
  let previewCamera = null;
  let previewCreature = null;
  let orbitYaw = 0.45;
  let orbitPitch = 0.35;
  let orbitDist = 3.6;
  let isDragging = false;
  let dragMoved = false;
  let lastMouseX = 0;
  let lastMouseY = 0;
  let previewRaf = null;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function initPreview() {
    if (previewInit || !canvas) return;
    previewInit = true;

    previewScene = new THREE.Scene();
    previewScene.background = new THREE.Color(0x0e100c);

    const hemi = new THREE.HemisphereLight(0xe6a87c, 0x263022, 1.0);
    previewScene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffcf99, 1.8);
    dir.position.set(4, 7, 5);
    previewScene.add(dir);

    const grid = new THREE.GridHelper(6, 10, 0x5a5646, 0x282e22);
    previewScene.add(grid);

    previewCreature = createPlayer();
    previewScene.add(previewCreature.group);

    previewCamera = new THREE.PerspectiveCamera(45, canvas.width / canvas.height, 0.1, 50);
    previewRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    previewRenderer.setSize(canvas.clientWidth || 420, canvas.clientHeight || 290, false);

    canvas.addEventListener('mousedown', (e) => {
      isDragging = true;
      dragMoved = false;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging || !open) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      orbitYaw -= dx * 0.012;
      orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.01, -0.35, 1.15);
    });

    window.addEventListener('mouseup', () => {
      isDragging = false;
    });

    canvas.addEventListener('click', (e) => {
      if (dragMoved || !activeBrushGene) return;
      if (playerState.dna.basic < ATTACH_BIOMASS_COST) {
        showFeedback(`BUTUH ${ATTACH_BIOMASS_COST} DNA DASAR!`);
        return;
      }

      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, previewCamera);
      const targets = previewCreature.getBodyRaycastTargets();
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return;

      const hit = hits[0];
      const localPos = previewCreature.anchors.bodyGroup.worldToLocal(hit.point.clone());

      playerState.dna.basic -= ATTACH_BIOMASS_COST;
      const created = player.addAttachment({
        ...activeBrushGene,
        position: [
          Number(localPos.x.toFixed(2)),
          Number(localPos.y.toFixed(2)),
          Number(localPos.z.toFixed(2)),
        ],
        rotation: [0, 0, 0],
        scale: 1,
        mirrored: Math.abs(localPos.x) > 0.12,
      });

      selectedAttId = created.id;
      syncPlayerStatsAndSave();
      refresh();
      if (onSfx) onSfx('splice');
      showFeedback(`DITEMPEL: ${created.speciesName.toUpperCase()} (${created.traitName.toUpperCase()})`);
    });
  }

  function syncPreviewCreature() {
    if (!previewCreature) return;
    for (const [slot, gene] of Object.entries(player.splicedGenes || {})) {
      previewCreature.applyGeneSplice(slot, gene);
    }
    previewCreature.setAttachments(player.attachments);
  }

  function renderPreviewLoop() {
    if (!open) return;
    previewRaf = requestAnimationFrame(renderPreviewLoop);
    if (!previewRenderer || !previewScene || !previewCamera) return;

    const w = canvas.clientWidth || 420;
    const h = canvas.clientHeight || 290;
    if (canvas.width !== w || canvas.height !== h) {
      previewRenderer.setSize(w, h, false);
      previewCamera.aspect = w / h;
      previewCamera.updateProjectionMatrix();
    }

    const cx = Math.sin(orbitYaw) * Math.cos(orbitPitch) * orbitDist;
    const cy = 0.9 + Math.sin(orbitPitch) * orbitDist;
    const cz = Math.cos(orbitYaw) * Math.cos(orbitPitch) * orbitDist;
    previewCamera.position.set(cx, cy, cz);
    previewCamera.lookAt(0, 0.9, 0);

    previewRenderer.render(previewScene, previewCamera);
  }

  function showFeedback(text) {
    if (!feedbackEl) return;
    feedbackEl.textContent = text;
    feedbackEl.classList.add('is-visible');
    if (feedbackTimeout) clearTimeout(feedbackTimeout);
    feedbackTimeout = setTimeout(() => {
      feedbackEl.classList.remove('is-visible');
    }, 1800);
  }

  function syncPlayerStatsAndSave() {
    const prevMaxHp = playerState.maxHp;
    playerState.maxHp =
      baseMaxHp + player.stats.maxHpBonus + (playerState.signatureBonuses?.maxHp || 0);
    if (playerState.maxHp > prevMaxHp) {
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + (playerState.maxHp - prevMaxHp));
    } else if (playerState.hp > playerState.maxHp) {
      playerState.hp = playerState.maxHp;
    }
    syncPreviewCreature();
    onHudUpdate();
    if (onSave) onSave();
  }

  function syncInspector() {
    const att = player.attachments.find((a) => a.id === selectedAttId);
    if (!inspectorEl) return;
    if (!att) {
      inspectorEl.hidden = true;
      return;
    }
    inspectorEl.hidden = false;
    if (inspectorNameEl) {
      inspectorNameEl.textContent = `${att.speciesName.toUpperCase()} (${att.traitName.toUpperCase()})`;
    }
    if (mirrorCheck) mirrorCheck.checked = att.mirrored;
    if (sliderPx) sliderPx.value = att.position[0];
    if (sliderPy) sliderPy.value = att.position[1];
    if (sliderPz) sliderPz.value = att.position[2];
    if (sliderRx) sliderRx.value = att.rotation[0];
    if (sliderRy) sliderRy.value = att.rotation[1];
    if (sliderRz) sliderRz.value = att.rotation[2];
    if (sliderScale) sliderScale.value = att.scale;
  }

  function bindInspectorEvents() {
    const updateFromSliders = () => {
      if (!selectedAttId) return;
      player.updateAttachment(selectedAttId, {
        position: [Number(sliderPx.value), Number(sliderPy.value), Number(sliderPz.value)],
        rotation: [Number(sliderRx.value), Number(sliderRy.value), Number(sliderRz.value)],
        scale: Number(sliderScale.value),
        mirrored: Boolean(mirrorCheck.checked),
      });
      syncPreviewCreature();
      if (onSave) onSave();
    };

    for (const el of [sliderPx, sliderPy, sliderPz, sliderRx, sliderRy, sliderRz, sliderScale, mirrorCheck]) {
      if (el) el.addEventListener('input', updateFromSliders);
    }

    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        if (!selectedAttId) return;
        player.removeAttachment(selectedAttId);
        selectedAttId = player.attachments[0]?.id || null;
        syncPlayerStatsAndSave();
        refresh();
        if (onSfx) onSfx('detach');
        showFeedback('BAGIAN DILEPAS');
      });
    }
  }
  bindInspectorEvents();

  function refresh() {
    const bankList = Object.values(playerState.geneBank || {});
    if (!activeBrushGene && bankList.length > 0) {
      activeBrushGene = bankList[0];
    }

    if (noteEl) {
      noteEl.hidden = false;
      noteEl.textContent = `BANK GEN: ${bankList.length} GEN · BIOMASSA: ${playerState.dna.basic} DNA DASAR (Biaya tempel: ${ATTACH_BIOMASS_COST} DNA Dasar/bagian).`;
    }

    if (bankListEl) {
      bankListEl.innerHTML = '';
      if (bankList.length === 0) {
        bankListEl.innerHTML =
          '<p class="editor-hint">Serap makhluk liar di arena untuk membuka bagian tubuh di Bank Gen.</p>';
      } else {
        for (const g of bankList) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'editor-item';
          if (activeBrushGene && activeBrushGene.speciesId === g.speciesId) {
            btn.classList.add('is-selected');
          }
          btn.innerHTML = `
            <span><strong>${g.speciesName}</strong> (${g.partType.toUpperCase()} · ${g.archetype})</span>
            <span class="dna-basic">${g.traitName}</span>
          `;
          btn.addEventListener('click', () => {
            activeBrushGene = g;
            refresh();
          });
          bankListEl.appendChild(btn);
        }
      }
    }

    if (attachedListEl) {
      attachedListEl.innerHTML = '';
      if (player.attachments.length === 0) {
        attachedListEl.innerHTML =
          '<p class="editor-hint">Belum ada bagian terpasang. Pilih gen di atas lalu klik permukaan tubuh alien di preview 3D.</p>';
      } else {
        for (const att of player.attachments) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'editor-item';
          if (att.id === selectedAttId) btn.classList.add('is-selected');
          btn.innerHTML = `
            <span>${att.speciesName} (${att.partType.toUpperCase()})</span>
            <span>${att.mirrored ? 'MIRROR' : 'SINGLE'} · ${att.scale.toFixed(1)}x</span>
          `;
          btn.addEventListener('click', () => {
            selectedAttId = att.id;
            refresh();
          });
          attachedListEl.appendChild(btn);
        }
      }
    }

    syncPreviewCreature();
    syncInspector();
  }

  function setOpen(nextOpen) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
    if (onSfx) onSfx(open ? 'ui_open' : 'ui_close');
    if (open) {
      initPreview();
      refresh();
      renderPreviewLoop();
    } else if (previewRaf) {
      cancelAnimationFrame(previewRaf);
      previewRaf = null;
    }
  }

  if (openBtn) openBtn.addEventListener('click', () => setOpen(!open));
  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    refresh,
  };
}

/**
 * Creates floating visual notification badges for DNA absorption and incoming damage.
 */
export function createNotificationFeed() {
  const container = document.getElementById('toast-container');
  const damageFlash = document.getElementById('damage-flash');
  let flashTimer = null;

  function push(text, variant = 'basic') {
    if (!container) return;
    const item = document.createElement('div');
    item.className = 'toast-item';
    if (variant === 'damage') item.classList.add('is-damage');
    if (variant === 'chitin') item.classList.add('is-chitin');
    if (variant === 'predator') item.classList.add('is-predator');
    item.textContent = text;
    container.appendChild(item);

    while (container.children.length > 5) {
      container.firstElementChild.remove();
    }

    setTimeout(() => {
      item.remove();
    }, 1600);
  }

  function flashDamage() {
    if (!damageFlash) return;
    damageFlash.classList.add('is-active');
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      damageFlash.classList.remove('is-active');
    }, 150);
  }

  return { push, flashDamage };
}

/**
 * Manages Main Menu, Respawn (Normal), and Permadeath Game Over (Hardcore) overlays.
 */
export function createGameMenuUI({
  onContinue,
  onStartNormal,
  onStartHardcore,
  onResetSave,
  onRespawn,
  onRestartFromZero,
}) {
  const mainMenu = document.getElementById('main-menu');
  const hud = document.getElementById('hud');
  const hudControls = document.getElementById('hud-controls');
  const continueBtn = document.getElementById('btn-continue');
  const continueMeta = document.getElementById('continue-meta');
  const resetSaveBtn = document.getElementById('btn-reset-save');
  const normalBtn = document.getElementById('btn-mode-normal');
  const hardcoreBtn = document.getElementById('btn-mode-hardcore');
  const respawnModal = document.getElementById('respawn-modal');
  const respawnBtn = document.getElementById('btn-respawn');
  const gameoverModal = document.getElementById('gameover-modal');
  const gameoverRestartBtn = document.getElementById('btn-gameover-restart');

  if (continueBtn) continueBtn.addEventListener('click', onContinue);
  if (normalBtn) normalBtn.addEventListener('click', onStartNormal);
  if (hardcoreBtn) hardcoreBtn.addEventListener('click', onStartHardcore);
  if (resetSaveBtn && onResetSave) resetSaveBtn.addEventListener('click', onResetSave);
  if (respawnBtn) respawnBtn.addEventListener('click', onRespawn);
  if (gameoverRestartBtn) gameoverRestartBtn.addEventListener('click', onRestartFromZero);

  function showMainMenu(savedData) {
    if (mainMenu) mainMenu.hidden = false;
    if (hud) hud.hidden = true;
    if (hudControls) hudControls.hidden = true;
    if (respawnModal) respawnModal.hidden = true;
    if (gameoverModal) gameoverModal.hidden = true;

    if (continueBtn && continueMeta) {
      if (savedData) {
        const spliceCount = Object.values(savedData.splicedGenes || {}).filter(Boolean).length;
        const modeLabel = savedData.mode === 'hardcore' ? 'HARDCORE' : 'NORMAL';
        const titleLabel = savedData.dynamicTitle ? ` · ${savedData.dynamicTitle}` : '';
        continueMeta.textContent = `${modeLabel}${titleLabel} · Gen Hibrida ${spliceCount}/5 · DNA (${savedData.dna.basic}/${savedData.dna.chitin}/${savedData.dna.predator})`;
        continueBtn.hidden = false;
        if (resetSaveBtn) resetSaveBtn.hidden = false;
      } else {
        continueBtn.hidden = true;
        if (resetSaveBtn) resetSaveBtn.hidden = true;
      }
    }
  }

  function showGameplay() {
    if (mainMenu) mainMenu.hidden = true;
    if (respawnModal) respawnModal.hidden = true;
    if (gameoverModal) gameoverModal.hidden = true;
    if (hud) hud.hidden = false;
    if (hudControls) hudControls.hidden = false;
  }

  function showRespawn() {
    if (respawnModal) respawnModal.hidden = false;
  }

  function showGameOver() {
    if (hud) hud.hidden = true;
    if (hudControls) hudControls.hidden = true;
    if (gameoverModal) gameoverModal.hidden = false;
  }

  return {
    showMainMenu,
    showGameplay,
    showRespawn,
    showGameOver,
  };
}

/**
 * Manages the Merchant Colony trade modal ([G]) for Biomass Core & Crystal Shard.
 */
export function createTradeUI({ playerState, onHudUpdate, onTradeComplete, onSave }) {
  const modal = document.getElementById('trade-modal');
  const grid = document.getElementById('trade-grid');
  const feedbackEl = document.getElementById('trade-feedback');
  const closeBtn = document.getElementById('btn-trade-close');

  let open = false;
  let feedbackTimeout = null;

  const TRADES = [
    {
      id: 'biomass_core',
      name: 'Biomass Core',
      tag: 'PEMULIHAN & KITIN',
      effect: 'Pulihkan +45 HP dan dapatkan +2 DNA Kitin.',
      cost: { basic: 3, chitin: 0, predator: 0 },
      apply() {
        playerState.hp = Math.min(playerState.maxHp, playerState.hp + 45);
        playerState.dna.chitin += 2;
      },
    },
    {
      id: 'crystal_shard',
      name: 'Crystal Shard',
      tag: 'ENERGI PREDATOR',
      effect: 'Dapatkan +2 DNA Predator dan +1 DNA Dasar.',
      cost: { basic: 0, chitin: 3, predator: 0 },
      apply() {
        playerState.dna.predator += 2;
        playerState.dna.basic += 1;
      },
    },
  ];

  function showFeedback(text) {
    if (!feedbackEl) return;
    feedbackEl.textContent = text;
    feedbackEl.classList.add('is-visible');
    if (feedbackTimeout) clearTimeout(feedbackTimeout);
    feedbackTimeout = setTimeout(() => {
      feedbackEl.classList.remove('is-visible');
    }, 1500);
  }

  function refresh() {
    if (!grid) return;
    grid.innerHTML = '';

    for (const item of TRADES) {
      const canAfford =
        playerState.dna.basic >= item.cost.basic &&
        playerState.dna.chitin >= item.cost.chitin;

      const costText =
        item.cost.basic > 0
          ? `<span class="cost-chip dna-basic">${item.cost.basic} DASAR</span>`
          : `<span class="cost-chip dna-chitin">${item.cost.chitin} KITIN</span>`;

      const card = document.createElement('div');
      card.className = 'evo-card';
      card.innerHTML = `
        <div class="evo-card-top">
          <span class="evo-slot">${item.tag}</span>
          <span class="evo-level">BARTER</span>
        </div>
        <h3 class="evo-name">${item.name}</h3>
        <p class="evo-effect">${item.effect}</p>
        <div class="evo-cost">${costText}</div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-btn';
      btn.textContent = canAfford ? `TUKAR ${item.name.toUpperCase()}` : 'DNA KURANG';
      btn.disabled = !canAfford;
      btn.addEventListener('click', () => {
        if (
          playerState.dna.basic < item.cost.basic ||
          playerState.dna.chitin < item.cost.chitin
        ) {
          return;
        }
        playerState.dna.basic -= item.cost.basic;
        playerState.dna.chitin -= item.cost.chitin;
        item.apply();
        if (onTradeComplete) onTradeComplete(item.name);
        onHudUpdate();
        if (onSave) onSave();
        refresh();
        showFeedback(`BARTER BERHASIL: ${item.name.toUpperCase()}`);
      });

      card.appendChild(btn);
      grid.appendChild(card);
    }
  }

  function setOpen(nextOpen) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (open) refresh();
  }

  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    refresh,
  };
}

/**
 * Manages the Warp Gate / Ark Organik modal ([H]) for interstellar travel.
 */
export function createWarpUI({ onTravelNextBiome, onOpenGalaxyMap }) {
  const modal = document.getElementById('warp-modal');
  const noteEl = document.getElementById('warp-status-note');
  const nextBiomeBtn = document.getElementById('btn-next-biome');
  const openGalaxyBtn = document.getElementById('btn-open-galaxy-from-warp');
  const closeBtn = document.getElementById('btn-warp-close');

  let open = false;

  function setOpen(nextOpen, context = {}) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (open && noteEl) {
      const { biomeName, conqueredCount } = context;
      noteEl.textContent = `PLANET SAAT INI: ${biomeName || 'Veridia Purba'} · PLANET DIKUASAI / SEKUTU: ${conqueredCount || 0}`;
    }
  }

  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));
  if (nextBiomeBtn) {
    nextBiomeBtn.addEventListener('click', () => {
      if (onTravelNextBiome) onTravelNextBiome();
      setOpen(false);
    });
  }
  if (openGalaxyBtn) {
    openGalaxyBtn.addEventListener('click', () => {
      setOpen(false);
      if (onOpenGalaxyMap) onOpenGalaxyMap();
    });
  }

  return {
    isOpen: () => open,
    open: (ctx) => setOpen(true, ctx),
    close: () => setOpen(false),
  };
}

/**
 * Manages the Bestiary / Species Catalog modal ([B]).
 */
export function createBestiaryUI({ getCatalog, getDiscoveredMap, getBiomeName }) {
  const modal = document.getElementById('bestiary-modal');
  const summaryEl = document.getElementById('bestiary-summary');
  const grid = document.getElementById('bestiary-grid');
  const openBtn = document.getElementById('btn-bestiary');
  const closeBtn = document.getElementById('btn-bestiary-close');

  let open = false;

  function refresh() {
    if (!grid) return;
    const catalog = getCatalog();
    const discovered = getDiscoveredMap();
    grid.innerHTML = '';

    let foundCount = 0;
    for (const sp of catalog) {
      if (discovered[sp.id]) foundCount++;
    }

    if (summaryEl) {
      summaryEl.textContent = `PLANET: ${getBiomeName()} · DITEMUKAN & DISERAP: ${foundCount} / ${catalog.length} SPESIES`;
    }

    for (const sp of catalog) {
      const count = discovered[sp.id] || 0;
      const isFound = count > 0;

      const card = document.createElement('div');
      card.className = 'evo-card';
      if (!isFound) card.classList.add('is-undiscovered');

      if (isFound) {
        card.innerHTML = `
          <div class="evo-card-top">
            <span class="evo-slot">#${String(sp.index).padStart(2, '0')} · ${sp.archetype.toUpperCase()}</span>
            <span class="evo-level">DISERAP x${count}</span>
          </div>
          <h3 class="evo-name">${sp.name}</h3>
          <p class="evo-effect">
            Material: ${sp.materialType.toUpperCase()} · Sifat: ${sp.aiTrait.toUpperCase()} · Ekstra: ${sp.extraLimb.toUpperCase()}
          </p>
          <div class="evo-cost">
            <span class="cost-chip dna-basic">${sp.signatureDna.name} (${sp.signatureDna.statBonusLabel})</span>
          </div>
        `;
      } else {
        card.innerHTML = `
          <div class="evo-card-top">
            <span class="evo-slot">#${String(sp.index).padStart(2, '0')} · ${sp.archetype.toUpperCase()}</span>
            <span class="evo-level">BELUM DITEMUKAN</span>
          </div>
          <h3 class="evo-name">???</h3>
          <p class="evo-effect">Kalahkan atau serap spesies ini di arena untuk membuka data genetik dan Signature DNA-nya.</p>
        `;
      }

      grid.appendChild(card);
    }
  }

  function setOpen(nextOpen) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
    if (open) refresh();
  }

  if (openBtn) openBtn.addEventListener('click', () => setOpen(!open));
  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    refresh,
  };
}

/**
 * Manages the Contextual Interaction modal ([G]) for diplomacy, intimidation, trading, or combat.
 */
export function createContextualUI({
  onPersuade,
  onIntimidate,
  onTrade,
  onAttack,
}) {
  const modal = document.getElementById('context-modal');
  const kickerEl = document.getElementById('context-kicker');
  const titleEl = document.getElementById('context-title');
  const descEl = document.getElementById('context-desc');
  const grid = document.getElementById('context-grid');
  const closeBtn = document.getElementById('btn-context-close');

  let open = false;
  let activeTarget = null;

  function renderOptions() {
    if (!grid || !activeTarget) return;
    grid.innerHTML = '';

    const { name, isWounded, isFierce, hp, maxHp } = activeTarget;
    if (kickerEl) {
      kickerEl.textContent = isWounded
        ? 'TARGET SEKARAT // KONDISI LEMAH'
        : isFierce
          ? 'MAKHLUK TERITORIAL / CERDAS'
          : 'MAKHLUK NETRAL / DAMAI';
    }
    if (titleEl) titleEl.textContent = name.toUpperCase();
    if (descEl) {
      descEl.textContent = `HP Target: ${Math.max(0, Math.round(hp))} / ${maxHp}. Pilih pendekatanmu terhadap makhluk ini:`;
    }

    const actions = [
      {
        slot: 'DIPLOMASI',
        label: 'Bujuk / Rekrut',
        desc: 'Ajak bergabung ke Squad. Peluang tinggi jika Diplomasi atau level mutasimu cukup. (+Diplomasi & +Kepemimpinan)',
        btnText: 'BUJUK BERGABUNG',
        available: true,
        handler: () => onPersuade(activeTarget),
      },
      {
        slot: 'DOMINASI',
        label: 'Paksa / Intimidasi',
        desc: isWounded
          ? 'Target sekarat (<25% HP)! Intimidasi pasti berhasil memaksanya tunduk. (+Notoriety & +Kepemimpinan)'
          : 'Gunakan ukuran dan kekuatanmu untuk memaksanya menjadi pengikut. (+Notoriety & +Kepemimpinan)',
        btnText: 'PAKSA TUNDUK',
        available: true,
        handler: () => onIntimidate(activeTarget),
      },
      {
        slot: 'DAGANG',
        label: 'Berdagang',
        desc: 'Tukar DNA menjadi Biomass Core atau Crystal Shard. (+Dagang)',
        btnText: 'BUKA BARTER',
        available: !isFierce,
        handler: () => onTrade(activeTarget),
      },
      {
        slot: 'TEMPUR',
        label: 'Serang Langsung',
        desc: 'Mulai pertarungan langsung. (+Agresi, dan +Notoriety jika target netral)',
        btnText: 'SERANG TARGET',
        available: true,
        handler: () => onAttack(activeTarget),
      },
    ];

    for (const act of actions) {
      if (!act.available) continue;
      const card = document.createElement('div');
      card.className = 'evo-card';
      card.innerHTML = `
        <div class="evo-card-top">
          <span class="evo-slot">${act.slot}</span>
          <span class="evo-level">AKSI</span>
        </div>
        <h3 class="evo-name">${act.label}</h3>
        <p class="evo-effect">${act.desc}</p>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-btn';
      btn.textContent = act.btnText;
      btn.addEventListener('click', () => {
        setOpen(false);
        act.handler();
      });

      card.appendChild(btn);
      grid.appendChild(card);
    }
  }

  function setOpen(nextOpen, target = null) {
    open = nextOpen;
    activeTarget = target;
    if (modal) modal.hidden = !open;
    if (open) renderOptions();
  }

  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: (target) => setOpen(true, target),
    close: () => setOpen(false),
  };
}

/**
 * Manages the Galaxy Map modal ([M]) showing 14 planets, danger, civilization, species, and ownership.
 */
export function createGalaxyUI({
  getCurrentPlanetIndex,
  getPlanetStatuses,
  getDiscoveredMap,
  canAlly,
  onTravelToPlanet,
  onAllyPlanet,
}) {
  const modal = document.getElementById('galaxy-modal');
  const summaryEl = document.getElementById('galaxy-summary');
  const grid = document.getElementById('galaxy-grid');
  const openBtn = document.getElementById('btn-galaxy');
  const closeBtn = document.getElementById('btn-galaxy-close');

  let open = false;

  function refresh() {
    if (!grid) return;
    const currentIdx = getCurrentPlanetIndex();
    const statuses = getPlanetStatuses();
    const discovered = getDiscoveredMap();
    grid.innerHTML = '';

    let conqueredCount = 0;
    let alliedCount = 0;
    for (const p of GALAXY_PLANETS) {
      const st = statuses[p.id] || p.defaultStatus;
      if (st === 'Dikuasai') conqueredCount++;
      if (st === 'Sekutu') alliedCount++;
    }

    if (summaryEl) {
      summaryEl.textContent = `PLANET SAAT INI: ${GALAXY_PLANETS[currentIdx].name.toUpperCase()} · DIKUASAI: ${conqueredCount} · SEKUTU: ${alliedCount}`;
    }

    for (const planet of GALAXY_PLANETS) {
      const isCurrent = planet.index === currentIdx;
      const status = statuses[planet.id] || planet.defaultStatus;
      const catalog = generatePlanetSpecies(planet.seed, planet.palette, 28);
      let foundSpecies = 0;
      for (const sp of catalog) {
        if (discovered[sp.id]) foundSpecies++;
      }

      const dangerStars = '★'.repeat(planet.danger) + '☆'.repeat(5 - planet.danger);
      const card = document.createElement('div');
      card.className = 'evo-card';
      if (isCurrent) card.classList.add('is-chosen');

      card.innerHTML = `
        <div class="evo-card-top">
          <span class="evo-slot">${CIV_LABELS[planet.civilization]}</span>
          <span class="evo-level">STATUS: ${status.toUpperCase()}</span>
        </div>
        <h3 class="evo-name">${planet.name}</h3>
        <p class="evo-effect">
          Bahaya: ${dangerStars} · Gravitasi: ${planet.gravity.toFixed(2)}G<br/>
          Spesies Ditemukan: ${foundSpecies} / ${catalog.length}
        </p>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-btn';
      btn.textContent = isCurrent ? 'SEDANG BERADA DI SINI' : `TERBANG KE ${planet.name.toUpperCase()}`;
      btn.disabled = isCurrent;
      btn.addEventListener('click', () => {
        setOpen(false);
        if (onTravelToPlanet) onTravelToPlanet(planet.index);
      });
      card.appendChild(btn);

      if (
        (planet.civilization === 'tribal' || planet.civilization === 'cyber') &&
        status === 'Berdaulat' &&
        canAlly()
      ) {
        const allyBtn = document.createElement('button');
        allyBtn.type = 'button';
        allyBtn.className = 'evo-btn';
        allyBtn.textContent = 'JADIKAN SEKUTU';
        allyBtn.addEventListener('click', () => {
          if (onAllyPlanet) onAllyPlanet(planet.id);
          refresh();
        });
        card.appendChild(allyBtn);
      }

      grid.appendChild(card);
    }
  }

  function setOpen(nextOpen) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
    if (open) refresh();
  }

  if (openBtn) openBtn.addEventListener('click', () => setOpen(!open));
  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    refresh,
  };
}

/**
 * Manages the Planet Leader Encounter modal ([G]) with 3 approaches: Fight, Intimidate, Negotiate.
 */
export function createLeaderUI({
  onFightLeader,
  onIntimidateLeader,
  onNegotiateLeader,
}) {
  const modal = document.getElementById('leader-modal');
  const kickerEl = document.getElementById('leader-kicker');
  const titleEl = document.getElementById('leader-title');
  const statsEl = document.getElementById('leader-stats-note');
  const grid = document.getElementById('leader-grid');
  const closeBtn = document.getElementById('btn-leader-close');

  let open = false;
  let activeInfo = null;

  function render() {
    if (!grid || !activeInfo) return;
    grid.innerHTML = '';

    const { leader, planet, playerPower, playerState, vectors } = activeInfo;
    if (kickerEl) {
      kickerEl.textContent =
        planet.civilization === 'wild'
          ? 'PENGUASA LIAR PLANET'
          : `PEMIMPIN PERADABAN (${planet.civilization.toUpperCase()})`;
    }
    if (titleEl) titleEl.textContent = leader.leaderName.toUpperCase();
    if (statsEl) {
      statsEl.textContent = `HP: ${Math.max(0, Math.round(leader.hp))}/${leader.maxHp} · Militer: ${leader.military} · Kebanggaan: ${leader.pride} · Kecerdasan: ${leader.intelligence} | Kekuatanmu+Squad: ${playerPower}`;
    }

    const isWounded = leader.hp < leader.maxHp * 0.25;
    const canIntimidate =
      isWounded || playerPower >= leader.military || (vectors.notoriety || 0) >= 25;

    const options = [
      {
        slot: 'KEKUATAN',
        name: isWounded ? 'Paksa Menyerah (Sekarat)' : 'Kalahkan dalam Pertarungan',
        desc: isWounded
          ? 'Pemimpin sekarat (<25% HP)! Paksa langsung menyerah menjadi wilayah Dikuasai (Paksa).'
          : 'Lawan pemimpin & pengawalnya. Mengalahkan pemimpin akan menjadikan planet Dikuasai (Paksa).',
        btnText: isWounded ? 'PAKSA MENYERAH' : 'MULAI PERTARUNGAN',
        disabled: false,
        handler: () => onFightLeader(leader, isWounded),
      },
      {
        slot: 'INTIMIDASI',
        name: 'Ancam / Intimidasi',
        desc: canIntimidate
          ? 'Kekuatanmu + Squad (atau Notoriety) melampaui militer planet! Pemimpin akan menyerah tanpa perang -> Dikuasai (Intimidasi).'
          : `Butuh Kekuatan+Squad >= ${leader.military} (saat ini ${playerPower}) atau Notoriety >= 25. Jika gagal, mereka akan menyerang!`,
        btnText: canIntimidate ? 'ANCAM SEKARANG (PASTI BERHASIL)' : 'COBA ANCAM (BERISIKO)',
        disabled: false,
        handler: () => onIntimidateLeader(leader, canIntimidate),
      },
    ];

    if (planet.civilization !== 'wild') {
      const hasTribute =
        playerState.biomassCores >= 1 || playerState.dna.predator >= 4;
      const highRep = (vectors.diplomacy || 0) >= 18 || (vectors.commerce || 0) >= 18;
      const canNegotiate = hasTribute || highRep;

      options.push({
        slot: 'DIPLOMASI',
        name: 'Negosiasi / Aliansi',
        desc: highRep
          ? 'Skor Diplomasi/Dagang tinggi! Buat perjanjian damai tanpa upeti -> Sekutu (Diplomasi).'
          : 'Berikan upeti (1 Biomass Core atau 4 DNA Predator) untuk menjadikan planet Sekutu (Diplomasi).',
        btnText: canNegotiate ? 'AJUKAN ALIANSI' : 'BUTUH UPETI / DIPLOMASI 18',
        disabled: !canNegotiate,
        handler: () => onNegotiateLeader(leader, highRep),
      });
    }

    for (const opt of options) {
      const card = document.createElement('div');
      card.className = 'evo-card';
      card.innerHTML = `
        <div class="evo-card-top">
          <span class="evo-slot">${opt.slot}</span>
          <span class="evo-level">PENAKLUKAN</span>
        </div>
        <h3 class="evo-name">${opt.name}</h3>
        <p class="evo-effect">${opt.desc}</p>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-btn';
      btn.textContent = opt.btnText;
      btn.disabled = opt.disabled;
      btn.addEventListener('click', () => {
        setOpen(false);
        opt.handler();
      });

      card.appendChild(btn);
      grid.appendChild(card);
    }
  }

  function setOpen(nextOpen, info = null) {
    open = nextOpen;
    activeInfo = info;
    if (modal) modal.hidden = !open;
    if (open) render();
  }

  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: (info) => setOpen(true, info),
    close: () => setOpen(false),
  };
}

/**
 * Manages the Character Status & Behavior Vectors modal ([C] / [Tab]).
 */
export function createStatusUI({ onSfx } = {}) {
  const modal = document.getElementById('status-modal');
  const openBtn = document.getElementById('btn-status');
  const closeBtn = document.getElementById('btn-status-close');
  let open = false;

  function setOpen(nextOpen) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
    if (onSfx) onSfx(open ? 'ui_open' : 'ui_close');
  }

  if (openBtn) openBtn.addEventListener('click', () => setOpen(!open));
  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
  };
}

/**
 * Manages the Pause Menu modal ([Esc] / [P]) with Resume, Audio controls, and Save & Return to Main Menu.
 */
export function createPauseUI({ onResume, onSaveAndExit, onSfx } = {}) {
  const modal = document.getElementById('pause-modal');
  const openBtn = document.getElementById('btn-pause');
  const resumeBtn = document.getElementById('btn-pause-resume');
  const exitBtn = document.getElementById('btn-pause-menu');
  let open = false;

  function setOpen(nextOpen) {
    open = nextOpen;
    if (modal) modal.hidden = !open;
    if (onSfx) onSfx(open ? 'ui_open' : 'ui_close');
  }

  if (openBtn) openBtn.addEventListener('click', () => setOpen(!open));
  if (resumeBtn) {
    resumeBtn.addEventListener('click', () => {
      setOpen(false);
      if (onResume) onResume();
    });
  }
  if (exitBtn) {
    exitBtn.addEventListener('click', () => {
      setOpen(false);
      if (onSaveAndExit) onSaveAndExit();
    });
  }

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
  };
}
