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
 * Evaluates Behavior Vectors to determine the player's emergent dynamic title.
 * @param {Record<string, number>} v
 * @returns {{ title: string, cls: string }}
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

  if (notoriety >= 15 && aggression >= 25) {
    return { title: 'BAJAK LAUT GALAKSI', cls: 'is-outlaw' };
  }
  if (notoriety >= 15) {
    return { title: 'OUTLAW / BURONAN', cls: 'is-outlaw' };
  }

  const maxScore = Math.max(aggression, leadership, commerce, diplomacy, exploration);
  if (maxScore < 10) {
    return { title: 'PENGEMBARA', cls: '' };
  }

  if (leadership >= 18 && aggression >= 24) {
    return { title: 'PANGLIMA PERANG', cls: 'is-hunter' };
  }
  if (leadership >= 18 && commerce >= 16) {
    return { title: 'PEMIMPIN KOLONI', cls: 'is-protector' };
  }
  if (commerce >= 18 && diplomacy >= 12) {
    return { title: 'BARON DAGANG', cls: 'is-protector' };
  }
  if (exploration >= maxScore && exploration >= 16) {
    return { title: 'KOLEKTOR / ILMUWAN', cls: 'is-explorer' };
  }
  if (diplomacy >= maxScore && diplomacy >= 14) {
    return { title: 'DIPLOMAT KOSMIK', cls: 'is-protector' };
  }
  if (leadership >= maxScore && leadership >= 14) {
    return { title: 'KOMANDAN KAWANAN', cls: 'is-protector' };
  }
  if (commerce >= maxScore && commerce >= 12) {
    return { title: 'SAUDAGAR SPORA', cls: 'is-protector' };
  }
  if (aggression >= maxScore && aggression >= 15) {
    return { title: 'PEMBURU LIAR', cls: 'is-hunter' };
  }

  return { title: 'PENGEMBARA', cls: '' };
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
