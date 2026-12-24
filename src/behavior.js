export const VECTOR_LABELS = {
  aggression: 'AGRESI',
  leadership: 'KEPEMIMPINAN',
  commerce: 'DAGANG',
  diplomacy: 'DIPLOMASI',
  exploration: 'EKSPLORASI',
  notoriety: 'NOTORIETY',
};

const DEFAULT_VECTORS = {
  aggression: 0,
  leadership: 0,
  commerce: 0,
  diplomacy: 0,
  exploration: 0,
  notoriety: 0,
};

/**
 * Evaluates Behavior Vectors to determine the player's emergent life path & dynamic title.
 * @param {Record<string, number>} v
 * @returns {{ title: string, pathKey: string, skillName: string, skillCooldown: number, cls: string }}
 */
export function computeDynamicTitle(v) {
  const {
    aggression = 0,
    leadership = 0,
    commerce = 0,
    diplomacy = 0,
    exploration = 0,
    notoriety = 0,
  } = v;

  if (notoriety >= 15) {
    return {
      title: 'BAJAK LAUT / PENJARAH',
      pathKey: 'outlaw',
      skillName: 'PLASMA RAID',
      skillCooldown: 4.0,
      cls: 'is-outlaw',
    };
  }

  const social = Math.max(commerce, diplomacy);
  const maxScore = Math.max(aggression, leadership, social, exploration);
  if (maxScore < 10) {
    return {
      title: 'PENGEMBARA',
      pathKey: 'wanderer',
      skillName: 'PULSE SURGE',
      skillCooldown: 5.0,
      cls: '',
    };
  }

  if (leadership >= maxScore && leadership >= 14) {
    return {
      title: 'PEMIMPIN / PANGLIMA',
      pathKey: 'commander',
      skillName: 'SUMMON BROOD',
      skillCooldown: 8.0,
      cls: 'is-protector',
    };
  }

  if (exploration >= maxScore && exploration >= 14) {
    return {
      title: 'PENJELAJAH / KOLEKTOR',
      pathKey: 'explorer',
      skillName: 'PLASMA BEAM',
      skillCooldown: 4.0,
      cls: 'is-explorer',
    };
  }

  if (social >= maxScore && social >= 12) {
    return {
      title: 'PEDAGANG / DIPLOMAT',
      pathKey: 'diplomat',
      skillName: 'BIO-AURA HEAL',
      skillCooldown: 7.0,
      cls: 'is-protector',
    };
  }

  if (aggression >= maxScore && aggression >= 15) {
    return {
      title: 'PEMBURU / PREDATOR',
      pathKey: 'predator',
      skillName: 'POUNCE / BITE',
      skillCooldown: 4.5,
      cls: 'is-hunter',
    };
  }

  return {
    title: 'PENGEMBARA',
    pathKey: 'wanderer',
    skillName: 'PULSE SURGE',
    skillCooldown: 5.0,
    cls: '',
  };
}

/**
 * Creates a Behavior Vector manager for emergent life paths.
 * @param {Partial<typeof DEFAULT_VECTORS>} [initial]
 */
export function createBehaviorSystem(initial = {}) {
  const vectors = { ...DEFAULT_VECTORS };
  setVectors(initial);

  function setVectors(source = {}) {
    for (const key of Object.keys(DEFAULT_VECTORS)) {
      vectors[key] = Math.max(0, Number(source[key]) || 0);
    }
  }

  function addVector(key, amount) {
    if (!(key in vectors)) return;
    vectors[key] = Math.max(0, vectors[key] + amount);
  }

  return {
    vectors,
    setVectors,
    addVector,
    computeDynamicTitle: () => computeDynamicTitle(vectors),
  };
}
