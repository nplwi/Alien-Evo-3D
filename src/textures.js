import * as THREE from 'three';

const textureCache = new Map();

function createCanvas(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function makeCachedTexture(key, drawFn, { repeatX = 1, repeatY = 1, isColor = false } = {}) {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${key}_${repeatX}_${repeatY}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey);
  }

  const canvas = createCanvas(256);
  const ctx = canvas.getContext('2d');
  drawFn(ctx, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;

  textureCache.set(cacheKey, tex);
  return tex;
}

/**
 * Speckled and grooved planetary soil bump + subtle detail map.
 */
export function getTerrainTextures(repeatX = 22, repeatY = 22) {
  const bumpMap = makeCachedTexture(
    'terrain_bump',
    (ctx, size) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, size, size);

      // Organic soil grooves
      for (let i = 0; i < 45; i++) {
        const y = (i * 29) % size;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(40,40,40,0.32)' : 'rgba(210,210,210,0.22)';
        ctx.lineWidth = 2 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.33, y + 10, size * 0.66, y - 10, size, y);
        ctx.stroke();
      }

      // Pebbles & speckles
      let seed = 1337;
      const nextRand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 420; i++) {
        const x = nextRand() * size;
        const y = nextRand() * size;
        const r = 1 + nextRand() * 3.5;
        const v = Math.floor(70 + nextRand() * 140);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeatX, repeatY }
  );

  return { bumpMap };
}

/**
 * Natural rock fractures and mineral grain bumpMap.
 */
export function getStoneTextures(repeatX = 2, repeatY = 2) {
  const bumpMap = makeCachedTexture(
    'stone_bump',
    (ctx, size) => {
      ctx.fillStyle = '#8a8a8a';
      ctx.fillRect(0, 0, size, size);

      let seed = 4242;
      const nextRand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      // Cracks
      for (let i = 0; i < 24; i++) {
        let x = nextRand() * size;
        let y = nextRand() * size;
        ctx.strokeStyle = 'rgba(25,25,25,0.65)';
        ctx.lineWidth = 1 + nextRand() * 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 4; s++) {
          x += (nextRand() - 0.5) * 48;
          y += (nextRand() - 0.5) * 48;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Mineral grain
      for (let i = 0; i < 300; i++) {
        const v = Math.floor(90 + nextRand() * 110);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.fillRect(nextRand() * size, nextRand() * size, 3, 3);
      }
    },
    { repeatX, repeatY }
  );

  return { bumpMap };
}

/**
 * Organic wood bark & stitched hide grain bumpMap.
 */
export function getWoodBarkTextures(repeatX = 2, repeatY = 2) {
  const bumpMap = makeCachedTexture(
    'wood_bump',
    (ctx, size) => {
      ctx.fillStyle = '#7c7c7c';
      ctx.fillRect(0, 0, size, size);

      for (let x = 0; x < size; x += 6) {
        const shade = 70 + ((x * 17) % 90);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(x, 0, 3, size);
      }
      ctx.strokeStyle = 'rgba(30,30,30,0.4)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const x = (i * 19) % size;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 8, size);
        ctx.stroke();
      }
    },
    { repeatX, repeatY }
  );

  return { bumpMap };
}

/**
 * Metallic panel seams and rivets bumpMap for Raider & Cyber civilizations.
 */
export function getMetalPanelTextures(repeatX = 2, repeatY = 2) {
  const bumpMap = makeCachedTexture(
    'metal_panel_bump',
    (ctx, size) => {
      ctx.fillStyle = '#9e9e9e';
      ctx.fillRect(0, 0, size, size);

      // Panel seams
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, size - 8, size - 8);
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.stroke();

      // Rivets along seams
      ctx.fillStyle = '#e0e0e0';
      const offsets = [16, 48, 80, 112, 144, 176, 208, 240];
      for (const p of offsets) {
        for (const r of [14, size / 2 - 12, size / 2 + 12, size - 14]) {
          ctx.beginPath();
          ctx.arc(p, r, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    { repeatX, repeatY }
  );

  return { bumpMap };
}

/**
 * Organic scales / dermal pattern bumpMap for creatures & player character.
 */
export function getOrganicScaleTextures(repeatX = 3, repeatY = 3) {
  const bumpMap = makeCachedTexture(
    'organic_scale_bump',
    (ctx, size) => {
      ctx.fillStyle = '#707070';
      ctx.fillRect(0, 0, size, size);

      const step = 24;
      for (let row = 0; row < size / step + 1; row++) {
        for (let col = 0; col < size / step + 1; col++) {
          const cx = col * step + (row % 2 === 0 ? 0 : step * 0.5);
          const cy = row * step;
          ctx.fillStyle = '#b8b8b8';
          ctx.beginPath();
          ctx.arc(cx, cy, step * 0.42, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3a3a3a';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    },
    { repeatX, repeatY }
  );

  return { bumpMap };
}
