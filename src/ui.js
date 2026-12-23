import { MUTATION_DEFS, getMutationCost } from './creature.js';

/**
 * Creates and manages the Cocoon / Evolution modal UI.
 */
export function createEvolutionUI({ player, playerState, baseMaxHp, onHudUpdate, onSave }) {
  const modal = document.getElementById('cocoon-modal');
  const grid = document.getElementById('cocoon-grid');
  const feedbackEl = document.getElementById('cocoon-feedback');
  const openBtn = document.getElementById('btn-cocoon');
  const closeBtn = document.getElementById('btn-cocoon-close');

  let open = false;
  let feedbackTimeout = null;

  function showFeedback(text) {
    if (!feedbackEl) return;
    feedbackEl.textContent = text;
    feedbackEl.classList.add('is-visible');
    if (feedbackTimeout) clearTimeout(feedbackTimeout);
    feedbackTimeout = setTimeout(() => {
      feedbackEl.classList.remove('is-visible');
    }, 1600);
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

  function refresh(justUpgradedType = null) {
    if (!grid) return;
    grid.innerHTML = '';

    for (const def of Object.values(MUTATION_DEFS)) {
      const currentLv = player.mutationLevels[def.id] || 0;
      const isMax = currentLv >= def.maxLevel;
      const nextLv = currentLv + 1;
      const cost = getMutationCost(def.id, nextLv);
      const affordable = !isMax && canAfford(cost);

      const card = document.createElement('div');
      card.className = 'evo-card';
      if (justUpgradedType === def.id) {
        card.classList.add('is-upgraded');
      }

      card.innerHTML = `
        <div class="evo-card-top">
          <span class="evo-slot">${def.slotLabel}</span>
          <span class="evo-level">LV ${currentLv} / ${def.maxLevel}</span>
        </div>
        <h3 class="evo-name">${def.name}</h3>
        <p class="evo-effect">${def.effectText}</p>
        <div class="evo-cost">
          ${isMax ? '<span class="cost-chip">EVOLUSI MAKSIMAL</span>' : formatCostBadges(cost)}
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'evo-btn';
      btn.textContent = isMax ? 'MAKSIMAL' : affordable ? `EVOLUSI KE LV ${nextLv}` : 'DNA KURANG';
      btn.disabled = isMax || !affordable;
      btn.addEventListener('click', () => handleUpgrade(def.id));

      card.appendChild(btn);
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
  onRespawn,
  onRestartFromZero,
}) {
  const mainMenu = document.getElementById('main-menu');
  const hud = document.getElementById('hud');
  const hudControls = document.getElementById('hud-controls');
  const continueBtn = document.getElementById('btn-continue');
  const continueMeta = document.getElementById('continue-meta');
  const normalBtn = document.getElementById('btn-mode-normal');
  const hardcoreBtn = document.getElementById('btn-mode-hardcore');
  const respawnModal = document.getElementById('respawn-modal');
  const respawnBtn = document.getElementById('btn-respawn');
  const gameoverModal = document.getElementById('gameover-modal');
  const gameoverRestartBtn = document.getElementById('btn-gameover-restart');

  if (continueBtn) continueBtn.addEventListener('click', onContinue);
  if (normalBtn) normalBtn.addEventListener('click', onStartNormal);
  if (hardcoreBtn) hardcoreBtn.addEventListener('click', onStartHardcore);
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
        continueMeta.textContent = `${modeLabel} · Mutasi Lv ${totalMut} · DNA (${savedData.dna.basic}/${savedData.dna.chitin}/${savedData.dna.predator})`;
        continueBtn.hidden = false;
      } else {
        continueBtn.hidden = true;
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
