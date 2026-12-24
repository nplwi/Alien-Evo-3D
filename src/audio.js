const AUDIO_STORAGE_KEY = 'alien-evo-3d-audio-v1';

function loadAudioPrefs() {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { bgmVolume: 0.4, sfxVolume: 0.6, bgmMuted: false, sfxMuted: false };
    const p = JSON.parse(raw);
    return {
      bgmVolume: typeof p.bgmVolume === 'number' ? Math.max(0, Math.min(1, p.bgmVolume)) : 0.4,
      sfxVolume: typeof p.sfxVolume === 'number' ? Math.max(0, Math.min(1, p.sfxVolume)) : 0.6,
      bgmMuted: Boolean(p.bgmMuted),
      sfxMuted: Boolean(p.sfxMuted),
    };
  } catch {
    return { bgmVolume: 0.4, sfxVolume: 0.6, bgmMuted: false, sfxMuted: false };
  }
}

export function createAudioSystem() {
  const prefs = loadAudioPrefs();
  let ctx = null;
  let bgmGain = null;
  let sfxGain = null;
  let unlocked = false;
  let currentCiv = 'wild';
  let activeAmbientNodes = [];
  let ambientInterval = null;

  function savePrefs() {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }

  function applyGains() {
    if (!ctx || !bgmGain || !sfxGain) return;
    const now = ctx.currentTime;
    bgmGain.gain.setTargetAtTime(prefs.bgmMuted ? 0 : prefs.bgmVolume * 0.32, now, 0.05);
    sfxGain.gain.setTargetAtTime(prefs.sfxMuted ? 0 : prefs.sfxVolume * 0.55, now, 0.03);
  }

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    bgmGain = ctx.createGain();
    sfxGain = ctx.createGain();
    bgmGain.connect(ctx.destination);
    sfxGain.connect(ctx.destination);
    applyGains();
    return true;
  }

  function unlock() {
    if (!ensureContext()) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!unlocked) {
      unlocked = true;
      startAmbient(currentCiv);
    }
  }

  function stopAmbient() {
    if (ambientInterval) {
      clearInterval(ambientInterval);
      ambientInterval = null;
    }
    for (const node of activeAmbientNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    activeAmbientNodes = [];
  }

  function startAmbient(civ) {
    currentCiv = civ || 'wild';
    if (!unlocked || !ctx || !bgmGain) return;
    stopAmbient();

    const now = ctx.currentTime;

    if (currentCiv === 'wild') {
      // Soft wind noise + low organic drone
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.18, now);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(bgmGain);
      noise.start();
      activeAmbientNodes.push(noise, filter, nGain);

      const drone = ctx.createOscillator();
      drone.type = 'sine';
      drone.frequency.setValueAtTime(55, now);
      const dGain = ctx.createGain();
      dGain.gain.setValueAtTime(0.25, now);
      drone.connect(dGain);
      dGain.connect(bgmGain);
      drone.start();
      activeAmbientNodes.push(drone, dGain);
    } else if (currentCiv === 'tribal') {
      // Warm low pad + slow tribal drum rhythm
      const pad = ctx.createOscillator();
      pad.type = 'triangle';
      pad.frequency.setValueAtTime(65.4, now);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.18, now);
      pad.connect(pGain);
      pGain.connect(bgmGain);
      pad.start();
      activeAmbientNodes.push(pad, pGain);

      let beat = 0;
      ambientInterval = setInterval(() => {
        if (!ctx || ctx.state !== 'running' || prefs.bgmMuted) return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const baseFreq = beat % 4 === 0 ? 92 : 74;
        osc.frequency.setValueAtTime(baseFreq, t);
        osc.frequency.exponentialRampToValueAtTime(38, t + 0.18);
        g.gain.setValueAtTime(0.32, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(g);
        g.connect(bgmGain);
        osc.start(t);
        osc.stop(t + 0.24);
        beat++;
      }, 850);
    } else if (currentCiv === 'raider') {
      // Tense industrial low rumble
      for (const freq of [46, 48.5]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(160, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.14, now);
        osc.connect(filter);
        filter.connect(g);
        g.connect(bgmGain);
        osc.start();
        activeAmbientNodes.push(osc, filter, g);
      }
    } else {
      // Cyber: smooth futuristic ambient synth pad
      const chord = [110, 164.81, 220, 277.18];
      for (const freq of chord) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.08, now);
        osc.connect(g);
        g.connect(bgmGain);
        osc.start();
        activeAmbientNodes.push(osc, g);
      }
    }
  }

  function playTone({ type = 'sine', f1 = 440, f2 = 440, dur = 0.12, vol = 0.35 }) {
    if (!unlocked || !ctx || !sfxGain || prefs.sfxMuted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    }
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function playSfx(name) {
    switch (name) {
      case 'jump':
        playTone({ type: 'sine', f1: 180, f2: 420, dur: 0.15, vol: 0.35 });
        break;
      case 'land':
        playTone({ type: 'triangle', f1: 120, f2: 55, dur: 0.1, vol: 0.3 });
        break;
      case 'dash':
        playTone({ type: 'sawtooth', f1: 320, f2: 110, dur: 0.16, vol: 0.25 });
        break;
      case 'attack':
        playTone({ type: 'square', f1: 240, f2: 95, dur: 0.11, vol: 0.25 });
        break;
      case 'hit':
        playTone({ type: 'sawtooth', f1: 150, f2: 60, dur: 0.18, vol: 0.4 });
        break;
      case 'kill':
        playTone({ type: 'triangle', f1: 260, f2: 520, dur: 0.18, vol: 0.35 });
        break;
      case 'laser':
        playTone({ type: 'sawtooth', f1: 880, f2: 210, dur: 0.22, vol: 0.28 });
        break;
      case 'dna':
        playTone({ type: 'sine', f1: 520, f2: 780, dur: 0.14, vol: 0.3 });
        break;
      case 'splice':
        playTone({ type: 'triangle', f1: 330, f2: 660, dur: 0.22, vol: 0.35 });
        break;
      case 'detach':
        playTone({ type: 'triangle', f1: 420, f2: 220, dur: 0.14, vol: 0.28 });
        break;
      case 'recruit':
        playTone({ type: 'sine', f1: 440, f2: 660, dur: 0.24, vol: 0.35 });
        break;
      case 'trade':
        playTone({ type: 'sine', f1: 600, f2: 900, dur: 0.16, vol: 0.3 });
        break;
      case 'warp':
        playTone({ type: 'sine', f1: 140, f2: 720, dur: 0.45, vol: 0.4 });
        break;
      case 'ui_open':
        playTone({ type: 'sine', f1: 360, f2: 540, dur: 0.09, vol: 0.22 });
        break;
      case 'ui_close':
        playTone({ type: 'sine', f1: 480, f2: 300, dur: 0.09, vol: 0.22 });
        break;
      case 'ui_click':
      default:
        playTone({ type: 'triangle', f1: 520, f2: 440, dur: 0.06, vol: 0.2 });
        break;
    }
  }

  return {
    unlock,
    setBiome(civ) {
      if (civ !== currentCiv || !activeAmbientNodes.length) {
        startAmbient(civ);
      }
    },
    playSfx,
    getSettings: () => ({ ...prefs }),
    setBgmVolume(v) {
      prefs.bgmVolume = Math.max(0, Math.min(1, Number(v)));
      applyGains();
      savePrefs();
    },
    setSfxVolume(v) {
      prefs.sfxVolume = Math.max(0, Math.min(1, Number(v)));
      applyGains();
      savePrefs();
    },
    toggleBgmMute() {
      prefs.bgmMuted = !prefs.bgmMuted;
      applyGains();
      savePrefs();
      return prefs.bgmMuted;
    },
    toggleSfxMute() {
      prefs.sfxMuted = !prefs.sfxMuted;
      applyGains();
      savePrefs();
      return prefs.sfxMuted;
    },
  };
}
