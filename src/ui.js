import { MUTATION_DEFS, getMutationCost } from './creature.js';

/**
 * Creates and manages the Cocoon / Evolution modal UI.
 * @param {{
 *   player: ReturnType<import('./creature.js').createPlayer>,
 *   playerState: { hp: number, maxHp: number, dna: { basic: number, chitin: number, predator: number } },
 *   baseMaxHp: number,
 *   onHudUpdate: () => void,
 * }} options
 */
export function createEvolutionUI({ player, playerState, baseMaxHp, onHudUpdate }) {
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
    if (modal) {
      modal.hidden = !open;
    }
    if (openBtn) {
      openBtn.setAttribute('aria-expanded', String(open));
    }
    if (open) {
      refresh();
    }
  }

  if (openBtn) {
    openBtn.addEventListener('click', () => setOpen(!open));
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', () => setOpen(false));
  }

  return {
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    refresh,
  };
}
