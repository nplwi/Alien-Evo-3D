import { MUTATION_DEFS, EVOLUTION_PATHS, getMutationCost } from './creature.js';
import { GALAXY_PLANETS, CIV_LABELS } from './galaxy.js';
import { generatePlanetSpecies, GENE_SLOTS } from './speciesGenerator.js';

const SPLICE_BIOMASS_COST = 2;

/**
 * Creates and manages the Cocoon / Evolution modal UI (Stage 1 & Stage 2 branching).
 */
export function createEvolutionUI({ player, playerState, baseMaxHp, onHudUpdate, onSave }) {
  const modal = document.getElementById('cocoon-modal');
  const grid = document.getElementById('cocoon-grid');
  const feedbackEl = document.getElementById('cocoon-feedback');
  const stage2NoteEl = document.getElementById('cocoon-stage2-note');
  const tabStage1 = document.getElementById('tab-stage1');
  const tabStage2 = document.getElementById('tab-stage2');
  const openBtn = document.getElementById('btn-cocoon');
  const closeBtn = document.getElementById('btn-cocoon-close');

  let open = false;
  let activeTab = 'stage1';
  let feedbackTimeout = null;

  function isStage2Unlocked() {
    const splicedCount = Object.values(player.splicedGenes || {}).filter(Boolean).length;
    const levels = Object.values(player.mutationLevels);
    const total = levels.reduce((sum, lv) => sum + lv, 0);
    return splicedCount >= 3 || total >= 12 || levels.some((lv) => lv >= 4);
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

  function canAfford(cost) {
    return (
      playerState.dna.basic >= cost.basic &&
      playerState.dna.chitin >= cost.chitin &&
      playerState.dna.predator >= cost.predator
    );
  }

  function formatCostBadges(cost) {
    const parts = [];
    if (cost.basic > 0) parts.push(`<span class="cost-chip dna-basic">${cost.basic} DASAR</span>`);
    if (cost.chitin > 0) parts.push(`<span class="cost-chip dna-chitin">${cost.chitin} KITIN</span>`);
    if (cost.predator > 0) {
      parts.push(`<span class="cost-chip dna-predator">${cost.predator} PREDATOR</span>`);
    }
    return parts.join('');
  }

  function handleUpgrade(type) {
    const def = MUTATION_DEFS[type];
    const currentLv = player.mutationLevels[type] || 0;
    if (!def || currentLv >= def.maxLevel) return;

    const nextLv = currentLv + 1;
    const cost = getMutationCost(type, nextLv);
    if (!canAfford(cost)) return;

    playerState.dna.basic -= cost.basic;
    playerState.dna.chitin -= cost.chitin;
    playerState.dna.predator -= cost.predator;

    player.applyMutation(type, nextLv);

    const prevMaxHp = playerState.maxHp;
    playerState.maxHp = baseMaxHp + player.stats.maxHpBonus;
    if (playerState.maxHp > prevMaxHp) {
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + (playerState.maxHp - prevMaxHp));
    }

    onHudUpdate();
    if (onSave) onSave();
    refresh(type);
    showFeedback(`MUTASI BERHASIL: ${def.name.toUpperCase()} LV ${nextLv}`);
  }

  function handleChoosePath(pathId) {
    const path = EVOLUTION_PATHS[pathId];
    if (!path || player.evolutionPath || !isStage2Unlocked()) return;
    if (!canAfford(path.cost)) return;

    playerState.dna.basic -= path.cost.basic;
    playerState.dna.chitin -= path.cost.chitin;
    playerState.dna.predator -= path.cost.predator;

    player.applyEvolutionPath(pathId);
    onHudUpdate();
    if (onSave) onSave();
    refresh(pathId);
    showFeedback(`METAMORFOSIS SEMPURNA: ${path.title}!`);
  }

  function handleSplice(slotId, gene) {
    if (gene && playerState.dna.basic < SPLICE_BIOMASS_COST) return;

    if (gene) {
      playerState.dna.basic -= SPLICE_BIOMASS_COST;
    }

    const prevMaxHp = playerState.maxHp;
    player.applyGeneSplice(slotId, gene);
    playerState.maxHp =
      baseMaxHp + player.stats.maxHpBonus + (playerState.signatureBonuses?.maxHp || 0);
    if (playerState.maxHp > prevMaxHp) {
      playerState.hp = Math.min(playerState.maxHp, playerState.hp + (playerState.maxHp - prevMaxHp));
    } else if (playerState.hp > playerState.maxHp) {
      playerState.hp = playerState.maxHp;
    }

    onHudUpdate();
    if (onSave) onSave();
    refresh(slotId);
    showFeedback(
      gene
        ? `GENE SPLICED: ${gene.speciesName.toUpperCase()} (${gene.traitName.toUpperCase()})`
        : `SLOT ${slotId.toUpperCase()} DIKEMBALIKAN KE ASLI`
    );
  }

  function refresh(justUpgradedId = null) {
    if (!grid) return;
    grid.innerHTML = '';

    const unlocked = isStage2Unlocked();
    if (tabStage1 && tabStage2) {
      tabStage1.classList.toggle('is-active', activeTab === 'stage1');
      tabStage1.setAttribute('aria-selected', String(activeTab === 'stage1'));
      tabStage2.classList.toggle('is-active', activeTab === 'stage2');
      tabStage2.classList.toggle('is-unlocked', unlocked && !player.evolutionPath);
      tabStage2.setAttribute('aria-selected', String(activeTab === 'stage2'));
      tabStage2.textContent = unlocked
        ? 'TAHAP 2: METAMORFOSIS (TERBUKA)'
        : 'TAHAP 2: METAMORFOSIS (TERKUNCI)';
    }

    if (activeTab === 'stage1') {
      const bankList = Object.values(playerState.geneBank || {});
      if (stage2NoteEl) {
        stage2NoteEl.hidden = false;
        stage2NoteEl.textContent = `GENE BANK: ${bankList.length} GEN SPESIES TERKUMPUL · BIAYA PASANG: ${SPLICE_BIOMASS_COST} DNA DASAR (BIOMASSA). Pasang minimal 3 slot untuk membuka Tahap 2.`;
      }

      for (const slot of GENE_SLOTS) {
        const currentGene = player.splicedGenes[slot.id];
        const matchingGenes = bankList.filter((g) => g.partType === slot.id);

        const card = document.createElement('div');
        card.className = 'evo-card';
        if (currentGene) card.classList.add('is-chosen');
        if (justUpgradedId === slot.id) card.classList.add('is-upgraded');

        card.innerHTML = `
          <div class="evo-card-top">
            <span class="evo-slot">${slot.label.toUpperCase()}</span>
            <span class="evo-level">${currentGene ? currentGene.archetype.toUpperCase() : 'BAWAAN ASLI'}</span>
          </div>
          <h3 class="evo-name">${currentGene ? currentGene.speciesName : 'Anatomi Asli'}</h3>
          <p class="evo-effect">
            ${
              currentGene
                ? `Trait: <strong>${currentGene.traitName}</strong> — ${currentGene.traitDesc}`
                : 'Belum ada gen hibrida terpasang pada slot ini.'
            }
          </p>
        `;

        if (matchingGenes.length > 0) {
          const select = document.createElement('select');
          select.className = 'cocoon-close';
          select.style.width = '100%';
          select.style.marginBottom = '6px';

          for (const g of matchingGenes) {
            const opt = document.createElement('option');
            opt.value = g.speciesId;
            opt.textContent = `${g.speciesName} (${g.archetype} · ${g.traitName})`;
            if (currentGene && currentGene.speciesId === g.speciesId) {
              opt.selected = true;
            }
            select.appendChild(opt);
          }
          card.appendChild(select);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'evo-btn';
          const canSplice = playerState.dna.basic >= SPLICE_BIOMASS_COST;
          btn.textContent = canSplice
            ? `PASANG GEN (${SPLICE_BIOMASS_COST} DASAR)`
            : `BUTUH ${SPLICE_BIOMASS_COST} DNA DASAR`;
          btn.disabled = !canSplice;
          btn.addEventListener('click', () => {
            const chosen = matchingGenes.find((g) => g.speciesId === select.value);
            if (chosen) handleSplice(slot.id, chosen);
          });
          card.appendChild(btn);
        } else {
          const hint = document.createElement('p');
          hint.className = 'evo-effect';
          hint.textContent = 'Serap spesies liar dengan gen slot ini untuk membuka.';
          card.appendChild(hint);
        }

        if (currentGene) {
          const resetBtn = document.createElement('button');
          resetBtn.type = 'button';
          resetBtn.className = 'cocoon-close';
          resetBtn.style.marginTop = '4px';
          resetBtn.textContent = 'LEPAS GEN (KEMBALI ASLI)';
          resetBtn.addEventListener('click', () => handleSplice(slot.id, null));
          card.appendChild(resetBtn);
        }

        grid.appendChild(card);
      }
      return;
    }

    // Stage 2: Branching Evolution Paths
    if (stage2NoteEl) {
      stage2NoteEl.hidden = false;
      if (player.evolutionPath) {
        const activePath = EVOLUTION_PATHS[player.evolutionPath];
        stage2NoteEl.textContent = `JALUR TERPILIH: ${activePath.title} — Gunakan tombol [F] di arena untuk mengaktifkan ${activePath.skillName}.`;
      } else if (!unlocked) {
        const total = Object.values(player.mutationLevels).reduce((a, b) => a + b, 0);
        stage2NoteEl.textContent = `TERKUNCI: Tingkatkan total level mutasi dasar hingga 12 (saat ini ${total}/12) atau salah satu mutasi ke Lv 4/4 untuk membuka Metamorfosis Tahap 2.`;
      } else {
        stage2NoteEl.textContent =
          'METAMORFOSIS TERBUKA: Pilih 1 dari 3 jalur evolusi puncak. Pilihan ini permanen untuk perjalanan ini.';
      }
    }

    for (const path of Object.values(EVOLUTION_PATHS)) {
      const isChosen = player.evolutionPath === path.id;
      const lockedByOther = Boolean(player.evolutionPath) && !isChosen;
      const affordable = unlocked && !player.evolutionPath && canAfford(path.cost);

      const card = document.createElement('div');
      card.className = 'evo-card';
      if (isChosen) card.classList.add('is-chosen');
      if (justUpgradedId === path.id) card.classList.add('is-upgraded');

      card.innerHTML = `
        <div class="evo-card-top">
          <span class="evo-slot">${path.subtitle.toUpperCase()}</span>
          <span class="evo-level">SKILL [F]: ${path.skillName}</span>
        </div>
        <h3 class="evo-name">${path.name}</h3>
        <p class="evo-effect">${path.desc}</p>
        <div class="evo-cost">
          ${isChosen ? '<span class="cost-chip">JALUR AKTIF</span>' : formatCostBadges(path.cost)}
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-btn';
      if (isChosen) {
        btn.textContent = 'JALUR TERPILIH';
        btn.disabled = true;
      } else if (lockedByOther) {
        btn.textContent = 'TERKUNCI (JALUR LAIN)';
        btn.disabled = true;
      } else if (!unlocked) {
        btn.textContent = 'SYARAT BELUM TERPENUHI';
        btn.disabled = true;
      } else if (!affordable) {
        btn.textContent = 'DNA KURANG';
        btn.disabled = true;
      } else {
        btn.textContent = `PILIH ${path.title}`;
        btn.disabled = false;
      }
      btn.addEventListener('click', () => handleChoosePath(path.id));

      card.appendChild(btn);
      grid.appendChild(card);
    }
  }

  if (tabStage1) {
    tabStage1.addEventListener('click', () => {
      activeTab = 'stage1';
      refresh();
    });
  }
  if (tabStage2) {
    tabStage2.addEventListener('click', () => {
      activeTab = 'stage2';
      refresh();
    });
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
        const totalMut = Object.values(savedData.mutations || {}).reduce((a, b) => a + b, 0);
        const modeLabel = savedData.mode === 'hardcore' ? 'HARDCORE' : 'NORMAL';
        const pathLabel =
          savedData.evolutionPath && EVOLUTION_PATHS[savedData.evolutionPath]
            ? ` · ${EVOLUTION_PATHS[savedData.evolutionPath].title}`
            : '';
        continueMeta.textContent = `${modeLabel}${pathLabel} · Mutasi Lv ${totalMut} · DNA (${savedData.dna.basic}/${savedData.dna.chitin}/${savedData.dna.predator})`;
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
