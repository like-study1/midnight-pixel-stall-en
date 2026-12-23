// 《深夜像素排档：终极版 v4.0》主机级 Web Audio 动态混音引擎（纯 ESM，零第三方依赖）
// 特性：
// - 12 份包内 MP3 预解码共享只读 AudioBuffer 复音引擎 + 浏览器无 Web Audio 时自动优雅降级为 <audio> 池
// - 4 路独立混音总线（master / bgm / sfx / ambient）+ 全局静音 + 平滑防爆音过渡 + 动态限幅器
// - 五声音阶连击升调与泛音铃声（serve / coin / perfect，combo >= 2）+ 立体声声像 pan
// - 6 种专属微合成终极版新音效（wok_flip / boss_horn / lab_create / drag_pick / shutter / combo_fanfare）
// - 4 座分店零体积程序化夜市环境音景（harbor / neon / canal / skyline）平滑交叉淡入淡出
// - 动态音乐状态响应：满堂红加速提亮（1.06x + 高频提亮）、开窗 220ms 低通丝滑滤波（680Hz <-> 18000Hz）、切后台自动挂起省电

export const AUDIO_TRACKS = Object.freeze([
  'bgm',
  'pour',
  'perfect',
  'sizzle',
  'bell',
  'serve',
  'refill',
  'coin',
  'clean',
  'trash',
  'warn',
  'finish',
]);

export const SFX_TRACKS = Object.freeze(AUDIO_TRACKS.filter((t) => t !== 'bgm'));

export const SYNTH_SOUNDS = Object.freeze([
  'wok_flip',
  'boss_horn',
  'lab_create',
  'drag_pick',
  'shutter',
  'combo_fanfare',
]);

export const AMBIENT_DISTRICTS = Object.freeze(['harbor', 'neon', 'canal', 'skyline']);

export const PENTATONIC_RATIOS = Object.freeze([1.0, 1.122, 1.26, 1.498, 1.682, 2.0]);

export const DEFAULT_VOLUMES = Object.freeze({
  master: 0.85,
  bgm: 0.50,
  sfx: 0.85,
  ambient: 0.38,
});

const TRACK_BASE_GAINS = Object.freeze({
  bgm: 0.58,
  pour: 0.78,
  perfect: 0.86,
  sizzle: 0.70,
  bell: 0.80,
  serve: 0.82,
  refill: 0.78,
  coin: 0.84,
  clean: 0.74,
  trash: 0.78,
  warn: 0.70,
  finish: 0.88,
});

const COMBO_PITCH_NAMES = new Set(['serve', 'coin', 'perfect']);
const SYNTH_FALLBACK_SAMPLE = Object.freeze({
  wok_flip: 'sizzle',
  boss_horn: 'bell',
  lab_create: 'finish',
  drag_pick: 'pour',
  shutter: 'clean',
  combo_fanfare: 'perfect',
});
const MAX_CONCURRENT_VOICES = 48;
const MUFFLE_LOW_HZ = 680;
const MUFFLE_OPEN_HZ = 18000;
const MUFFLE_RAMP_SEC = 0.22;
const FEVER_RATE = 1.06;
const NORMAL_RATE = 1.0;

function clamp(v, min, max) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function normalizeDistrict(id) {
  return AMBIENT_DISTRICTS.includes(id) ? id : 'harbor';
}

function sanitizeVolumes(raw, fallback = DEFAULT_VOLUMES) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    master: typeof src.master === 'number' && Number.isFinite(src.master) ? clamp(src.master, 0, 1) : fallback.master,
    bgm: typeof src.bgm === 'number' && Number.isFinite(src.bgm) ? clamp(src.bgm, 0, 1) : fallback.bgm,
    sfx: typeof src.sfx === 'number' && Number.isFinite(src.sfx) ? clamp(src.sfx, 0, 1) : fallback.sfx,
    ambient: typeof src.ambient === 'number' && Number.isFinite(src.ambient) ? clamp(src.ambient, 0, 1) : fallback.ambient,
  };
}

function safeDisconnect(node) {
  if (!node || typeof node.disconnect !== 'function') return;
  try {
    node.disconnect();
  } catch (_) {}
}

function safeStop(node, when) {
  if (!node || typeof node.stop !== 'function') return;
  try {
    if (typeof when === 'number') node.stop(when);
    else node.stop();
  } catch (_) {}
}

function rampLinear(param, target, now, duration = 0.035) {
  if (!param) return;
  const safeTarget = Number.isFinite(target) ? target : 0;
  try {
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(now);
    }
    if (typeof param.setValueAtTime === 'function') {
      const cur = typeof param.value === 'number' && Number.isFinite(param.value) ? param.value : safeTarget;
      param.setValueAtTime(cur, now);
    }
    if (duration > 0 && typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(safeTarget, now + duration);
    } else if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(safeTarget, now);
    } else {
      param.value = safeTarget;
    }
  } catch (_) {
    try {
      param.value = safeTarget;
    } catch (__) {}
  }
}

function rampExponential(param, target, now, duration = 0.22) {
  if (!param) return;
  const safeTarget = Math.max(20, Number.isFinite(target) ? target : 20);
  try {
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(now);
    }
    const curRaw = typeof param.value === 'number' && Number.isFinite(param.value) ? param.value : safeTarget;
    const curSafe = Math.max(20, curRaw);
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(curSafe, now);
    }
    if (duration > 0 && typeof param.exponentialRampToValueAtTime === 'function') {
      param.exponentialRampToValueAtTime(safeTarget, now + duration);
    } else if (duration > 0 && typeof param.linearRampToValueAtTime === 'function') {
      param.linearRampToValueAtTime(safeTarget, now + duration);
    } else {
      param.value = safeTarget;
    }
  } catch (_) {
    try {
      param.value = safeTarget;
    } catch (__) {}
  }
}

function decodeAudioSafe(ctx, arrayBuffer) {
  return new Promise((resolve, reject) => {
    try {
      const maybePromise = ctx.decodeAudioData(
        arrayBuffer,
        (decoded) => resolve(decoded),
        (err) => reject(err || new Error('decodeAudioData failed')),
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

function createNoiseBuffers(ctx) {
  const sampleRate = Math.max(8000, Math.min(96000, ctx.sampleRate || 44100));
  const length = Math.floor(sampleRate * 3.0);
  const white = ctx.createBuffer(1, length, sampleRate);
  const pink = ctx.createBuffer(1, length, sampleRate);
  const wData = white.getChannelData(0);
  const pData = pink.getChannelData(0);

  // Deterministic PRNG for consistent cozy noise floor with seamless loop crossfade
  let seed = 0x5eed1234;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  }

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const w = rand();
    wData[i] = w * 0.55;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    const p = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.085;
    b6 = w * 0.115926;
    pData[i] = clamp(p, -0.95, 0.95);
  }

  // Smooth loop seam over last 2048 samples so 3s loop has zero click
  const fadeLen = Math.min(2048, Math.floor(length * 0.08));
  for (let i = 0; i < fadeLen; i++) {
    const t = i / fadeLen;
    const tailIdx = length - fadeLen + i;
    wData[tailIdx] = wData[tailIdx] * (1 - t) + wData[i] * t;
    pData[tailIdx] = pData[tailIdx] * (1 - t) + pData[i] * t;
  }

  return { white, pink };
}

export function createDefinitiveAudioManager(options = {}) {
  const basePath = typeof options.basePath === 'string' && options.basePath.length > 0
    ? options.basePath.replace(/\/+$/, '')
    : './assets/audio';
  const storageBridge = options.storage && typeof options.storage === 'object' ? options.storage : null;
  const onChange = typeof options.onChange === 'function'
    ? options.onChange
    : typeof options.onSettingsChange === 'function'
      ? options.onSettingsChange
      : null;

  const fetchImpl = typeof options.fetch === 'function'
    ? options.fetch
    : typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function'
      ? globalThis.fetch.bind(globalThis)
      : null;

  const AudioCtxCtor = options.forceFallback
    ? null
    : options.AudioContext ||
      (typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext)) ||
      null;

  const HtmlAudioCtor = options.AudioElement ||
    (typeof globalThis !== 'undefined' && typeof globalThis.Audio === 'function' ? globalThis.Audio : null);

  // Hydrate initial volumes / muted from storage bridge if available, then override with explicit options
  let initialVolumes = { ...DEFAULT_VOLUMES };
  let initialMuted = false;
  if (storageBridge && typeof storageBridge.getPreferences === 'function') {
    try {
      const prefs = storageBridge.getPreferences();
      if (prefs && prefs.volumes) initialVolumes = sanitizeVolumes(prefs.volumes, initialVolumes);
      if (prefs && typeof prefs.muted === 'boolean') initialMuted = prefs.muted;
    } catch (_) {}
  }
  if (options.volumes || options.initialVolumes) {
    initialVolumes = sanitizeVolumes(options.volumes || options.initialVolumes, initialVolumes);
  }
  if (typeof options.muted === 'boolean') {
    initialMuted = options.muted;
  }

  const volumes = { ...initialVolumes };
  let muted = Boolean(initialMuted);
  let unlocked = false;
  let explicitPaused = false;
  let hiddenPaused = false;
  let feverMode = false;
  let muffled = false;
  let district = normalizeDistrict(options.district || 'harbor');
  let destroyed = false;

  let backend = AudioCtxCtor ? 'webaudio' : HtmlAudioCtor ? 'htmlaudio' : 'noop';

  // Web Audio graph state
  let ctx = null;
  let compressor = null;
  let masterGain = null;
  let bgmGain = null;
  let bgmMuffleFilter = null;
  let bgmFeverFilter = null;
  let sfxGain = null;
  let ambientGain = null;
  let ambientMuffleFilter = null;
  let noiseBuffers = null;

  const buffers = new Map();
  const bufferPromises = new Map();
  let bgmSource = null;
  let bgmVoiceGain = null;
  let activeVoices = 0;

  // Ambient scene runtime state
  let ambientSession = null;
  const cleanupTimers = new Set();

  // HTML5 <audio> fallback state
  let fallbackBgm = null;
  let fallbackPools = null;

  // Diagnostic telemetry
  let lastPlay = null;
  let currentFilterHz = MUFFLE_OPEN_HZ;
  let currentBgmRate = NORMAL_RATE;

  function isEffectivelyPaused() {
    return explicitPaused || hiddenPaused || destroyed;
  }

  function persistSettings() {
    const payload = {
      volumes: { ...volumes },
      muted,
    };
    if (storageBridge) {
      try {
        if (typeof storageBridge.updatePreferences === 'function') {
          storageBridge.updatePreferences(payload);
        } else if (typeof storageBridge.savePreferences === 'function') {
          storageBridge.savePreferences(payload);
        }
      } catch (_) {}
    }
    if (onChange) {
      try {
        onChange(payload);
      } catch (_) {}
    }
  }

  function scheduleCleanup(fn, delayMs) {
    const id = setTimeout(() => {
      cleanupTimers.delete(id);
      try {
        fn();
      } catch (_) {}
    }, delayMs);
    cleanupTimers.add(id);
    return id;
  }

  // ==================== Web Audio Graph Setup ====================

  function initWebAudioGraph() {
    if (ctx || !AudioCtxCtor || destroyed) return Boolean(ctx);
    try {
      ctx = new AudioCtxCtor();
    } catch (_) {
      ctx = null;
      backend = HtmlAudioCtor ? 'htmlaudio' : 'noop';
      return false;
    }

    try {
      masterGain = ctx.createGain();
      bgmGain = ctx.createGain();
      sfxGain = ctx.createGain();
      ambientGain = ctx.createGain();

      bgmMuffleFilter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
      bgmFeverFilter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
      ambientMuffleFilter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
      compressor = typeof ctx.createDynamicsCompressor === 'function' ? ctx.createDynamicsCompressor() : null;

      if (bgmMuffleFilter) {
        bgmMuffleFilter.type = 'lowpass';
        bgmMuffleFilter.frequency.value = muffled ? MUFFLE_LOW_HZ : MUFFLE_OPEN_HZ;
        bgmMuffleFilter.Q.value = 0.85;
      }
      if (bgmFeverFilter) {
        bgmFeverFilter.type = 'highshelf';
        bgmFeverFilter.frequency.value = 2200;
        bgmFeverFilter.gain.value = feverMode ? 4.5 : 0;
      }
      if (ambientMuffleFilter) {
        ambientMuffleFilter.type = 'lowpass';
        ambientMuffleFilter.frequency.value = muffled ? 1400 : MUFFLE_OPEN_HZ;
        ambientMuffleFilter.Q.value = 0.7;
      }
      if (compressor) {
        if (compressor.threshold) compressor.threshold.value = -6;
        if (compressor.knee) compressor.knee.value = 18;
        if (compressor.ratio) compressor.ratio.value = 6;
        if (compressor.attack) compressor.attack.value = 0.005;
        if (compressor.release) compressor.release.value = 0.12;
      }

      // Wire buses
      if (bgmFeverFilter && bgmMuffleFilter) {
        bgmFeverFilter.connect(bgmMuffleFilter);
        bgmMuffleFilter.connect(bgmGain);
      } else if (bgmMuffleFilter) {
        bgmMuffleFilter.connect(bgmGain);
      }
      bgmGain.connect(masterGain);

      sfxGain.connect(masterGain);

      if (ambientMuffleFilter) {
        ambientMuffleFilter.connect(ambientGain);
      }
      ambientGain.connect(masterGain);

      if (compressor) {
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }

      // Initialize gains cleanly
      masterGain.gain.value = muted ? 0 : volumes.master;
      bgmGain.gain.value = volumes.bgm;
      sfxGain.gain.value = volumes.sfx;
      ambientGain.gain.value = volumes.ambient;

      if (typeof ctx.createBuffer === 'function') {
        noiseBuffers = createNoiseBuffers(ctx);
      }
      backend = 'webaudio';
      return true;
    } catch (_) {
      ctx = null;
      backend = HtmlAudioCtor ? 'htmlaudio' : 'noop';
      return false;
    }
  }

  function applyBusGains(rampSec = 0.035) {
    if (ctx && masterGain) {
      const now = ctx.currentTime || 0;
      rampLinear(masterGain.gain, muted ? 0 : volumes.master, now, rampSec);
      rampLinear(bgmGain.gain, volumes.bgm, now, rampSec);
      rampLinear(sfxGain.gain, volumes.sfx, now, rampSec);
      rampLinear(ambientGain.gain, volumes.ambient, now, rampSec);
    }
    syncFallbackAudio();
  }

  function applyFilterAndFeverState(rampMuffleSec = MUFFLE_RAMP_SEC) {
    currentFilterHz = muffled ? MUFFLE_LOW_HZ : MUFFLE_OPEN_HZ;
    currentBgmRate = feverMode ? FEVER_RATE : NORMAL_RATE;

    if (ctx) {
      const now = ctx.currentTime || 0;
      if (bgmMuffleFilter && bgmMuffleFilter.frequency) {
        rampExponential(bgmMuffleFilter.frequency, currentFilterHz, now, rampMuffleSec);
      }
      if (ambientMuffleFilter && ambientMuffleFilter.frequency) {
        rampExponential(ambientMuffleFilter.frequency, muffled ? 1400 : MUFFLE_OPEN_HZ, now, rampMuffleSec);
      }
      if (bgmFeverFilter && bgmFeverFilter.gain) {
        rampLinear(bgmFeverFilter.gain, feverMode ? 4.5 : 0, now, 0.35);
      }
      if (bgmSource && bgmSource.playbackRate) {
        rampLinear(bgmSource.playbackRate, currentBgmRate, now, feverMode ? 0.35 : 0.45);
      }
    }

    if (fallbackBgm) {
      try {
        fallbackBgm.playbackRate = currentBgmRate;
      } catch (_) {}
    }
  }

  // ==================== Buffer Preload & BGM ====================

  function loadTrackBuffer(name) {
    if (!ctx || !fetchImpl || destroyed) return Promise.resolve(null);
    if (buffers.has(name)) return Promise.resolve(buffers.get(name));
    if (bufferPromises.has(name)) return bufferPromises.get(name);

    const url = `${basePath}/${name}.mp3`;
    const p = Promise.resolve()
      .then(() => fetchImpl(url))
      .then((res) => {
        if (!res || (typeof res.ok === 'boolean' && !res.ok)) {
          throw new Error(`HTTP error loading ${url}`);
        }
        return res.arrayBuffer();
      })
      .then((arrBuf) => {
        if (destroyed || !ctx) return null;
        return decodeAudioSafe(ctx, arrBuf);
      })
      .then((decoded) => {
        if (decoded && !destroyed) {
          buffers.set(name, decoded);
          if (name === 'bgm' && unlocked && !isEffectivelyPaused()) {
            startWebAudioBgm();
          }
        }
        return decoded || null;
      })
      .catch(() => {
        bufferPromises.delete(name);
        return null;
      });

    bufferPromises.set(name, p);
    return p;
  }

  function preloadAllBuffers() {
    if (!ctx || !fetchImpl || destroyed) return Promise.resolve([]);
    return Promise.all(AUDIO_TRACKS.map((name) => loadTrackBuffer(name)));
  }

  function startWebAudioBgm() {
    if (!ctx || bgmSource || destroyed || !unlocked || isEffectivelyPaused()) return;
    const buf = buffers.get('bgm');
    if (!buf) return;

    try {
      const src = ctx.createBufferSource();
      const vGain = ctx.createGain();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = currentBgmRate;

      const now = ctx.currentTime || 0;
      vGain.gain.setValueAtTime ? vGain.gain.setValueAtTime(0.0001, now) : (vGain.gain.value = 0.0001);
      rampLinear(vGain.gain, TRACK_BASE_GAINS.bgm, now, 0.35);

      src.connect(vGain);
      const target = bgmFeverFilter || bgmMuffleFilter || bgmGain;
      vGain.connect(target);

      src.onended = () => {
        if (bgmSource === src) {
          bgmSource = null;
          bgmVoiceGain = null;
        }
        safeDisconnect(src);
        safeDisconnect(vGain);
      };

      src.start(0);
      bgmSource = src;
      bgmVoiceGain = vGain;
    } catch (_) {}
  }

  function stopWebAudioBgm() {
    if (!bgmSource) return;
    const src = bgmSource;
    const vGain = bgmVoiceGain;
    bgmSource = null;
    bgmVoiceGain = null;
    safeStop(src);
    safeDisconnect(src);
    safeDisconnect(vGain);
  }

  // ==================== Stereo Routing Helper ====================

  function connectToSfxBus(node, pan = 0) {
    if (!ctx || !sfxGain) return null;
    const clampedPan = clamp(pan, -1, 1);
    if (Math.abs(clampedPan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      try {
        const panner = ctx.createStereoPanner();
        panner.pan.value = clampedPan;
        node.connect(panner);
        panner.connect(sfxGain);
        return panner;
      } catch (_) {}
    }
    node.connect(sfxGain);
    return null;
  }

  // ==================== Pentatonic Chime & Micro-Synthesized SFX ====================

  function playToneVoice({
    type = 'sine',
    freqStart = 440,
    freqEnd = null,
    startOffset = 0,
    duration = 0.16,
    attack = 0.005,
    peakGain = 0.16,
    pan = 0,
  }) {
    if (!ctx || !sfxGain || activeVoices >= MAX_CONCURRENT_VOICES) return;
    try {
      const now = (ctx.currentTime || 0) + Math.max(0, startOffset);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      if (typeof freqEnd === 'number' && freqEnd > 0) {
        if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
        } else if (typeof osc.frequency.linearRampToValueAtTime === 'function') {
          osc.frequency.linearRampToValueAtTime(Math.max(20, freqEnd), now + duration);
        }
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(clamp(peakGain, 0.001, 0.6), now + Math.min(attack, duration * 0.4));
      if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      } else {
        gain.gain.linearRampToValueAtTime(0.0001, now + duration);
      }

      osc.connect(gain);
      const panner = connectToSfxBus(gain, pan);

      activeVoices += 1;
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeVoices = Math.max(0, activeVoices - 1);
        safeDisconnect(osc);
        safeDisconnect(gain);
        safeDisconnect(panner);
      };
      osc.onended = cleanup;
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {}
  }

  function playNoiseBurst({
    bufferKind = 'white',
    filterType = 'bandpass',
    freqStart = 1200,
    freqMid = null,
    freqEnd = null,
    Q = 1.5,
    startOffset = 0,
    duration = 0.14,
    attack = 0.008,
    peakGain = 0.2,
    pan = 0,
  }) {
    if (!ctx || !sfxGain || !noiseBuffers || activeVoices >= MAX_CONCURRENT_VOICES) return;
    try {
      const now = (ctx.currentTime || 0) + Math.max(0, startOffset);
      const src = ctx.createBufferSource();
      src.buffer = bufferKind === 'pink' ? noiseBuffers.pink : noiseBuffers.white;
      const filter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
      const gain = ctx.createGain();

      if (filter) {
        filter.type = filterType;
        filter.Q.value = Q;
        filter.frequency.setValueAtTime(Math.max(30, freqStart), now);
        if (typeof freqMid === 'number') {
          filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqMid), now + duration * 0.42);
        }
        if (typeof freqEnd === 'number') {
          filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
        }
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(clamp(peakGain, 0.001, 0.6), now + Math.min(attack, duration * 0.4));
      if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      } else {
        gain.gain.linearRampToValueAtTime(0.0001, now + duration);
      }

      if (filter) {
        src.connect(filter);
        filter.connect(gain);
      } else {
        src.connect(gain);
      }
      const panner = connectToSfxBus(gain, pan);

      activeVoices += 1;
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeVoices = Math.max(0, activeVoices - 1);
        safeDisconnect(src);
        safeDisconnect(filter);
        safeDisconnect(gain);
        safeDisconnect(panner);
      };
      src.onended = cleanup;
      const offset = Math.random() * 1.5;
      src.start(now, offset, duration + 0.03);
    } catch (_) {}
  }

  function playPentatonicChime(ratio, combo, pan = 0, volScale = 1) {
    const root = 523.25 * ratio; // C5 pentatonic upward
    const gain = 0.14 * clamp(volScale, 0.2, 1.4);
    playToneVoice({
      type: 'sine',
      freqStart: root,
      duration: 0.22,
      attack: 0.004,
      peakGain: gain,
      pan,
    });
    playToneVoice({
      type: 'triangle',
      freqStart: root * 2,
      duration: 0.13,
      attack: 0.004,
      peakGain: gain * 0.32,
      pan,
    });
    if (combo >= 6) {
      playToneVoice({
        type: 'sine',
        freqStart: root * 1.5,
        startOffset: 0.035,
        duration: 0.19,
        attack: 0.005,
        peakGain: gain * 0.45,
        pan,
      });
    }
  }

  function playSynthSound(name, opts = {}) {
    const pan = clamp(opts.pan || 0, -1, 1);
    const pitch = clamp(opts.pitch || 1, 0.5, 2.2);
    const vol = clamp(typeof opts.volume === 'number' ? opts.volume : 1, 0.1, 1.5);

    switch (name) {
      case 'wok_flip': {
        // 猛火颠勺呼哧 + 铁锅铿锵
        playNoiseBurst({
          bufferKind: 'pink',
          filterType: 'bandpass',
          freqStart: 420 * pitch,
          freqMid: 1480 * pitch,
          freqEnd: 580 * pitch,
          Q: 1.7,
          duration: 0.18,
          attack: 0.014,
          peakGain: 0.24 * vol,
          pan,
        });
        playToneVoice({
          type: 'triangle',
          freqStart: 1120 * pitch,
          freqEnd: 1280 * pitch,
          startOffset: 0.02,
          duration: 0.085,
          attack: 0.003,
          peakGain: 0.13 * vol,
          pan,
        });
        playToneVoice({
          type: 'sine',
          freqStart: 1760 * pitch,
          freqEnd: 1640 * pitch,
          startOffset: 0.025,
          duration: 0.07,
          attack: 0.003,
          peakGain: 0.08 * vol,
          pan,
        });
        return true;
      }

      case 'boss_horn': {
        // 美食大考开场铜锣鼓
        playToneVoice({
          type: 'sine',
          freqStart: 148 * pitch,
          freqEnd: 52 * pitch,
          duration: 0.34,
          attack: 0.006,
          peakGain: 0.34 * vol,
          pan,
        });
        const gongPartials = [220, 330, 446, 668];
        gongPartials.forEach((f, idx) => {
          playToneVoice({
            type: idx % 2 === 0 ? 'triangle' : 'sine',
            freqStart: f * pitch,
            freqEnd: f * pitch * 0.992,
            startOffset: 0.02,
            duration: 0.66 - idx * 0.07,
            attack: 0.018,
            peakGain: (0.14 / (idx + 1)) * vol,
            pan,
          });
        });
        playNoiseBurst({
          bufferKind: 'pink',
          filterType: 'bandpass',
          freqStart: 920 * pitch,
          freqEnd: 620 * pitch,
          Q: 1.2,
          startOffset: 0.02,
          duration: 0.45,
          attack: 0.02,
          peakGain: 0.14 * vol,
          pan,
        });
        return true;
      }

      case 'lab_create': {
        // 研发成功华丽大九和弦琶音
        const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
        notes.forEach((freq, i) => {
          playToneVoice({
            type: 'triangle',
            freqStart: freq * pitch,
            startOffset: i * 0.055,
            duration: 0.36,
            attack: 0.008,
            peakGain: 0.14 * vol,
            pan: clamp(pan + (i - 2) * 0.12, -1, 1),
          });
          playToneVoice({
            type: 'sine',
            freqStart: freq * 2 * pitch,
            startOffset: i * 0.055 + 0.006,
            duration: 0.22,
            attack: 0.006,
            peakGain: 0.045 * vol,
            pan: clamp(pan + (i - 2) * 0.12, -1, 1),
          });
        });
        return true;
      }

      case 'drag_pick': {
        // 轻巧拾取啵音
        playToneVoice({
          type: 'sine',
          freqStart: 390 * pitch,
          freqEnd: 710 * pitch,
          duration: 0.065,
          attack: 0.004,
          peakGain: 0.19 * vol,
          pan,
        });
        return true;
      }

      case 'shutter': {
        // 相机快门咔嚓双响 + 轻柔反光板低响
        playNoiseBurst({
          bufferKind: 'white',
          filterType: 'bandpass',
          freqStart: 2400 * pitch,
          freqEnd: 1800 * pitch,
          Q: 1.8,
          duration: 0.026,
          attack: 0.002,
          peakGain: 0.20 * vol,
          pan,
        });
        playToneVoice({
          type: 'sine',
          freqStart: 190 * pitch,
          freqEnd: 95 * pitch,
          duration: 0.032,
          attack: 0.002,
          peakGain: 0.16 * vol,
          pan,
        });
        playNoiseBurst({
          bufferKind: 'white',
          filterType: 'bandpass',
          freqStart: 3300 * pitch,
          freqEnd: 2400 * pitch,
          Q: 2.1,
          startOffset: 0.048,
          duration: 0.028,
          attack: 0.002,
          peakGain: 0.17 * vol,
          pan,
        });
        return true;
      }

      case 'combo_fanfare': {
        // 满堂红 / 套餐满贯华彩和弦
        const lead = [523.25, 659.25, 783.99, 1046.5];
        lead.forEach((freq, i) => {
          playToneVoice({
            type: 'triangle',
            freqStart: freq * pitch,
            startOffset: i * 0.045,
            duration: 0.22,
            attack: 0.006,
            peakGain: 0.14 * vol,
            pan,
          });
        });
        const chord = [523.25, 783.99, 1046.5, 1318.51];
        chord.forEach((freq, i) => {
          playToneVoice({
            type: i === 0 ? 'triangle' : 'sine',
            freqStart: freq * pitch,
            startOffset: 0.18,
            duration: 0.46,
            attack: 0.012,
            peakGain: 0.11 * vol,
            pan: clamp(pan + (i - 1.5) * 0.15, -1, 1),
          });
        });
        return true;
      }

      default:
        return false;
    }
  }

  // ==================== 4-District Procedural Ambience ====================

  function stopAmbientSession(fadeOutSec = 0.45) {
    const session = ambientSession;
    ambientSession = null;
    if (!session) return;

    session.stopped = true;
    for (const timerId of session.timers) {
      clearTimeout(timerId);
    }
    session.timers.clear();

    if (ctx && session.master && fadeOutSec > 0 && !destroyed) {
      const now = ctx.currentTime || 0;
      rampLinear(session.master.gain, 0.0001, now, fadeOutSec);
      scheduleCleanup(() => {
        session.sources.forEach((s) => safeStop(s));
        session.nodes.forEach((n) => safeDisconnect(n));
      }, Math.ceil(fadeOutSec * 1000) + 60);
    } else {
      session.sources.forEach((s) => safeStop(s));
      session.nodes.forEach((n) => safeDisconnect(n));
    }
  }

  function startAmbientSession(targetDistrict) {
    if (!ctx || !noiseBuffers || !ambientGain || destroyed || !unlocked || isEffectivelyPaused()) return;
    if (ambientSession && ambientSession.district === targetDistrict && !ambientSession.stopped) return;

    stopAmbientSession(0.45);

    const session = {
      district: targetDistrict,
      stopped: false,
      master: null,
      sources: [],
      nodes: [],
      timers: new Set(),
    };

    try {
      const now = ctx.currentTime || 0;
      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime ? bedGain.gain.setValueAtTime(0.0001, now) : (bedGain.gain.value = 0.0001);
      rampLinear(bedGain.gain, 1.0, now, 0.6);

      const outTarget = ambientMuffleFilter || ambientGain;
      bedGain.connect(outTarget);
      session.master = bedGain;
      session.nodes.push(bedGain);

      const addLoopNoise = (kind, filterCfg, lfoCfg, level) => {
        const src = ctx.createBufferSource();
        src.buffer = kind === 'white' ? noiseBuffers.white : noiseBuffers.pink;
        src.loop = true;

        const filter = typeof ctx.createBiquadFilter === 'function' ? ctx.createBiquadFilter() : null;
        const g = ctx.createGain();
        g.gain.value = level;

        if (filter && filterCfg) {
          filter.type = filterCfg.type || 'lowpass';
          filter.frequency.value = filterCfg.freq || 400;
          filter.Q.value = filterCfg.Q || 0.8;
          src.connect(filter);
          filter.connect(g);
          session.nodes.push(filter);
        } else {
          src.connect(g);
        }

        g.connect(bedGain);
        session.sources.push(src);
        session.nodes.push(src, g);

        if (lfoCfg && typeof ctx.createOscillator === 'function') {
          const lfo = ctx.createOscillator();
          const lfoDepth = ctx.createGain();
          lfo.type = 'sine';
          lfo.frequency.value = lfoCfg.rate || 0.15;
          lfoDepth.gain.value = lfoCfg.depth || 100;
          lfo.connect(lfoDepth);
          if (lfoCfg.target === 'gain') {
            lfoDepth.connect(g.gain);
          } else if (filter && filter.frequency) {
            lfoDepth.connect(filter.frequency);
          }
          lfo.start(now);
          session.sources.push(lfo);
          session.nodes.push(lfo, lfoDepth);
        }

        src.start(now, Math.random() * 1.2);
      };

      const scheduleAmbientAccent = (minMs, maxMs, triggerFn) => {
        const loop = () => {
          if (session.stopped || destroyed) return;
          const wait = minMs + Math.random() * (maxMs - minMs);
          const tid = setTimeout(() => {
            session.timers.delete(tid);
            if (session.stopped || destroyed || isEffectivelyPaused() || !ctx) return;
            try {
              triggerFn();
            } catch (_) {}
            loop();
          }, wait);
          session.timers.add(tid);
        };
        loop();
      };

      if (targetDistrict === 'harbor') {
        // 海港夜浪呼吸 + 远处炭炉微噼啪
        addLoopNoise(
          'pink',
          { type: 'lowpass', freq: 340, Q: 0.75 },
          { rate: 0.14, depth: 150, target: 'freq' },
          0.34,
        );
        addLoopNoise(
          'pink',
          { type: 'bandpass', freq: 180, Q: 0.9 },
          { rate: 0.09, depth: 0.06, target: 'gain' },
          0.16,
        );
        scheduleAmbientAccent(550, 1550, () => {
          if (!ctx || !noiseBuffers) return;
          const t = ctx.currentTime || 0;
          const src = ctx.createBufferSource();
          src.buffer = noiseBuffers.white;
          const f = ctx.createBiquadFilter();
          f.type = 'bandpass';
          f.frequency.value = 1800 + Math.random() * 1400;
          f.Q.value = 3.0;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.045 + Math.random() * 0.035, t + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
          src.connect(f);
          f.connect(g);
          g.connect(bedGain);
          src.onended = () => {
            safeDisconnect(src);
            safeDisconnect(f);
            safeDisconnect(g);
          };
          src.start(t, Math.random() * 2, 0.03);
        });
      } else if (targetDistrict === 'neon') {
        // 治愈赛博雨夜沙沙细雨 + 极轻霓虹暖底噪
        addLoopNoise(
          'pink',
          { type: 'bandpass', freq: 1180, Q: 0.55 },
          { rate: 0.08, depth: 0.04, target: 'gain' },
          0.26,
        );
        addLoopNoise(
          'white',
          { type: 'highpass', freq: 2600, Q: 0.6 },
          null,
          0.045,
        );
        // Subtle warm city drone
        if (typeof ctx.createOscillator === 'function') {
          const hum = ctx.createOscillator();
          const humFilter = ctx.createBiquadFilter();
          const humGain = ctx.createGain();
          hum.type = 'triangle';
          hum.frequency.value = 108;
          humFilter.type = 'lowpass';
          humFilter.frequency.value = 180;
          humGain.gain.value = 0.032;
          hum.connect(humFilter);
          humFilter.connect(humGain);
          humGain.connect(bedGain);
          hum.start(now);
          session.sources.push(hum);
          session.nodes.push(hum, humFilter, humGain);
        }
        // Soft window raindrop plinks
        scheduleAmbientAccent(650, 1750, () => {
          if (!ctx) return;
          const t = ctx.currentTime || 0;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          const f0 = 920 + Math.random() * 680;
          osc.frequency.setValueAtTime(f0, t);
          osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, t + 0.045);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.025, t + 0.003);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          osc.connect(g);
          g.connect(bedGain);
          osc.onended = () => {
            safeDisconnect(osc);
            safeDisconnect(g);
          };
          osc.start(t);
          osc.stop(t + 0.06);
        });
      } else if (targetDistrict === 'canal') {
        // 宁静水乡夜虫微鸣与水波
        addLoopNoise(
          'pink',
          { type: 'bandpass', freq: 460, Q: 1.3 },
          { rate: 0.21, depth: 130, target: 'freq' },
          0.20,
        );
        // Distant soft night crickets
        scheduleAmbientAccent(1300, 2900, () => {
          if (!ctx) return;
          const base = ctx.currentTime || 0;
          const pulses = 2 + Math.floor(Math.random() * 2);
          const freq = 3750 + Math.random() * 350;
          for (let i = 0; i < pulses; i++) {
            const t = base + i * 0.095;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.022, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
            osc.connect(g);
            g.connect(bedGain);
            osc.onended = () => {
              safeDisconnect(osc);
              safeDisconnect(g);
            };
            osc.start(t);
            osc.stop(t + 0.075);
          }
        });
      } else {
        // skyline: 高空微风轻拂氛围 + 极轻风铃泛音
        addLoopNoise(
          'pink',
          { type: 'bandpass', freq: 340, Q: 1.8 },
          { rate: 0.11, depth: 110, target: 'freq' },
          0.22,
        );
        addLoopNoise(
          'pink',
          { type: 'bandpass', freq: 820, Q: 2.2 },
          { rate: 0.17, depth: 180, target: 'freq' },
          0.10,
        );
        scheduleAmbientAccent(3400, 6200, () => {
          if (!ctx) return;
          const t = ctx.currentTime || 0;
          const notes = [1046.5, 1174.66, 1318.51, 1567.98];
          const f = notes[Math.floor(Math.random() * notes.length)];
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.022, t + 0.025);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
          osc.connect(g);
          g.connect(bedGain);
          osc.onended = () => {
            safeDisconnect(osc);
            safeDisconnect(g);
          };
          osc.start(t);
          osc.stop(t + 0.7);
        });
      }

      ambientSession = session;
    } catch (_) {
      session.stopped = true;
      session.nodes.forEach((n) => safeDisconnect(n));
    }
  }

  // ==================== HTML5 <audio> Fallback ====================

  function createFallbackTrack(src, loop) {
    const el = new HtmlAudioCtor();
    el.preload = 'auto';
    el.loop = loop;
    el.src = src;
    return el;
  }

  function ensureFallbackInit() {
    if (fallbackPools || !HtmlAudioCtor || destroyed) return;
    try {
      fallbackBgm = createFallbackTrack(`${basePath}/bgm.mp3`, true);
      fallbackPools = {};
      for (const name of SFX_TRACKS) {
        const list = [];
        for (let i = 0; i < 3; i++) {
          list.push(createFallbackTrack(`${basePath}/${name}.mp3`, false));
        }
        fallbackPools[name] = { list, cursor: 0 };
      }
    } catch (_) {
      fallbackPools = {};
    }
  }

  function syncFallbackAudio() {
    if (backend !== 'htmlaudio' || !fallbackBgm) return;
    const bgmVol = muted ? 0 : clamp(volumes.master * volumes.bgm * TRACK_BASE_GAINS.bgm, 0, 1);
    try {
      fallbackBgm.volume = bgmVol;
      fallbackBgm.playbackRate = currentBgmRate;
      if (!unlocked || isEffectivelyPaused() || muted || bgmVol <= 0) {
        fallbackBgm.pause();
      } else {
        const p = fallbackBgm.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) {}
  }

  // ==================== Lifecycle & Visibility ====================

  function syncContextPowerState() {
    if (destroyed) return;
    if (ctx) {
      if (isEffectivelyPaused()) {
        stopAmbientSession(0.08);
        if (typeof ctx.suspend === 'function' && ctx.state === 'running') {
          try {
            const p = ctx.suspend();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
      } else if (unlocked) {
        if (typeof ctx.resume === 'function' && ctx.state === 'suspended') {
          try {
            const p = ctx.resume();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
        startWebAudioBgm();
        startAmbientSession(district);
      }
    } else if (backend === 'htmlaudio') {
      if (isEffectivelyPaused() && fallbackPools) {
        for (const key of Object.keys(fallbackPools)) {
          for (const el of fallbackPools[key].list) {
            try {
              el.pause();
            } catch (_) {}
          }
        }
      }
      syncFallbackAudio();
    }
  }

  let visibilityHandler = null;
  if (
    options.autoVisibility !== false &&
    typeof globalThis !== 'undefined' &&
    globalThis.document &&
    typeof globalThis.document.addEventListener === 'function'
  ) {
    hiddenPaused = Boolean(globalThis.document.hidden);
    visibilityHandler = () => {
      hiddenPaused = Boolean(globalThis.document.hidden);
      syncContextPowerState();
    };
    globalThis.document.addEventListener('visibilitychange', visibilityHandler);
  }

  // ==================== Public API ====================

  return {
    unlock() {
      if (destroyed) return false;
      unlocked = true;
      if (backend === 'webaudio') {
        const ok = initWebAudioGraph();
        if (ok && ctx) {
          applyBusGains(0.02);
          applyFilterAndFeverState(0.02);
          if (!isEffectivelyPaused() && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
            try {
              const p = ctx.resume();
              if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch (_) {}
          }
          void preloadAllBuffers();
          if (!isEffectivelyPaused()) {
            startWebAudioBgm();
            startAmbientSession(district);
          }
          return true;
        }
      }
      if (backend === 'htmlaudio') {
        ensureFallbackInit();
        syncFallbackAudio();
        return true;
      }
      return true;
    },

    preload() {
      if (destroyed) return Promise.resolve([]);
      if (backend === 'webaudio' && initWebAudioGraph()) {
        return preloadAllBuffers();
      }
      if (backend === 'htmlaudio') {
        ensureFallbackInit();
      }
      return Promise.resolve([]);
    },

    play(name, opts = {}) {
      if (destroyed || !name || typeof name !== 'string') return false;
      const playOpts = opts && typeof opts === 'object' ? opts : {};
      const combo = typeof playOpts.combo === 'number' && Number.isFinite(playOpts.combo) ? Math.floor(playOpts.combo) : 0;
      const basePitch = clamp(typeof playOpts.pitch === 'number' ? playOpts.pitch : 1, 0.5, 2.2);
      const pan = clamp(typeof playOpts.pan === 'number' ? playOpts.pan : 0, -1, 1);
      const volScale = clamp(typeof playOpts.volume === 'number' ? playOpts.volume : 1, 0.05, 1.6);

      let pentatonicRatio = 1.0;
      let playbackRate = basePitch;
      if (COMBO_PITCH_NAMES.has(name) && combo >= 2) {
        const idx = Math.min(PENTATONIC_RATIOS.length - 1, Math.max(0, combo - 1));
        pentatonicRatio = PENTATONIC_RATIOS[idx];
        playbackRate = clamp((1 + (pentatonicRatio - 1) * 0.28) * basePitch, 0.5, 2.4);
      }

      lastPlay = {
        name,
        combo,
        pan,
        pentatonicRatio,
        playbackRate,
        muted,
        unlocked,
        timestamp: Date.now(),
      };

      if (!unlocked || isEffectivelyPaused() || muted) return false;
      if (volumes.master <= 0 || volumes.sfx <= 0) return false;

      // Dedicated procedural synth sounds
      if (SYNTH_SOUNDS.includes(name)) {
        if (ctx && sfxGain) {
          return playSynthSound(name, { pitch: basePitch, pan, volume: volScale });
        }
        if (backend === 'htmlaudio') {
          const mapped = SYNTH_FALLBACK_SAMPLE[name];
          if (mapped) {
            ensureFallbackInit();
            const pool = fallbackPools && fallbackPools[mapped];
            if (pool && pool.list.length) {
              const player = pool.list[pool.cursor];
              pool.cursor = (pool.cursor + 1) % pool.list.length;
              try {
                player.currentTime = 0;
                player.volume = clamp(volumes.master * volumes.sfx * (TRACK_BASE_GAINS[mapped] || 0.78) * volScale, 0, 1);
                player.playbackRate = basePitch;
                const p = player.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
                return true;
              } catch (_) {}
            }
          }
        }
        return false;
      }

      // Bundled sample sounds
      if (!SFX_TRACKS.includes(name)) return false;

      if (ctx && sfxGain) {
        const buf = buffers.get(name);
        if (!buf) {
          void loadTrackBuffer(name);
          if (COMBO_PITCH_NAMES.has(name) && combo >= 2) {
            playPentatonicChime(pentatonicRatio, combo, pan, volScale);
          }
          return false;
        }
        if (activeVoices >= MAX_CONCURRENT_VOICES) return false;

        try {
          const now = ctx.currentTime || 0;
          const src = ctx.createBufferSource();
          const vGain = ctx.createGain();
          src.buffer = buf;
          src.playbackRate.value = playbackRate;

          const gainVal = clamp((TRACK_BASE_GAINS[name] || 0.8) * volScale, 0.01, 1.2);
          if (typeof vGain.gain.setValueAtTime === 'function') {
            vGain.gain.setValueAtTime(0.0001, now);
            vGain.gain.linearRampToValueAtTime(gainVal, now + 0.004);
          } else {
            vGain.gain.value = gainVal;
          }

          src.connect(vGain);
          const panner = connectToSfxBus(vGain, pan);

          activeVoices += 1;
          let cleaned = false;
          src.onended = () => {
            if (cleaned) return;
            cleaned = true;
            activeVoices = Math.max(0, activeVoices - 1);
            safeDisconnect(src);
            safeDisconnect(vGain);
            safeDisconnect(panner);
          };
          src.start(now);

          if (COMBO_PITCH_NAMES.has(name) && combo >= 2) {
            playPentatonicChime(pentatonicRatio, combo, pan, volScale);
          }
          return true;
        } catch (_) {
          return false;
        }
      }

      if (backend === 'htmlaudio') {
        ensureFallbackInit();
        const pool = fallbackPools && fallbackPools[name];
        if (!pool || !pool.list.length) return false;
        const player = pool.list[pool.cursor];
        pool.cursor = (pool.cursor + 1) % pool.list.length;
        try {
          player.currentTime = 0;
          player.volume = clamp(volumes.master * volumes.sfx * (TRACK_BASE_GAINS[name] || 0.8) * volScale, 0, 1);
          player.playbackRate = playbackRate;
          const p = player.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
          return true;
        } catch (_) {
          return false;
        }
      }

      return false;
    },

    setVolumes(patch = {}) {
      if (!patch || typeof patch !== 'object') return { ...volumes };
      const next = sanitizeVolumes(patch, volumes);
      volumes.master = next.master;
      volumes.bgm = next.bgm;
      volumes.sfx = next.sfx;
      volumes.ambient = next.ambient;
      applyBusGains(0.035);
      persistSettings();
      return { ...volumes };
    },

    setVolume(channel, value) {
      if (!Object.prototype.hasOwnProperty.call(volumes, channel)) return { ...volumes };
      return this.setVolumes({ [channel]: value });
    },

    getVolumes() {
      return { ...volumes };
    },

    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      applyBusGains(0.04);
      persistSettings();
      return muted;
    },

    isMuted() {
      return muted;
    },

    toggleMuted() {
      return this.setMuted(!muted);
    },

    setDistrict(districtId) {
      const next = normalizeDistrict(districtId);
      const changed = next !== district;
      district = next;
      if (unlocked && !isEffectivelyPaused() && ctx) {
        if (changed || !ambientSession) {
          startAmbientSession(district);
        }
      }
      return district;
    },

    getDistrict() {
      return district;
    },

    setFeverMode(active) {
      feverMode = Boolean(active);
      applyFilterAndFeverState(MUFFLE_RAMP_SEC);
      return feverMode;
    },

    isFeverMode() {
      return feverMode;
    },

    setMuffled(nextMuffled) {
      muffled = Boolean(nextMuffled);
      applyFilterAndFeverState(MUFFLE_RAMP_SEC);
      return muffled;
    },

    isMuffled() {
      return muffled;
    },

    setPaused(nextPaused) {
      explicitPaused = Boolean(nextPaused);
      syncContextPowerState();
      return isEffectivelyPaused();
    },

    isPaused() {
      return isEffectivelyPaused();
    },

    exportSettings() {
      return {
        volumes: { ...volumes },
        muted,
      };
    },

    applySettings(settings) {
      if (!settings || typeof settings !== 'object') return this.exportSettings();
      if (settings.volumes && typeof settings.volumes === 'object') {
        const next = sanitizeVolumes(settings.volumes, volumes);
        volumes.master = next.master;
        volumes.bgm = next.bgm;
        volumes.sfx = next.sfx;
        volumes.ambient = next.ambient;
      }
      if (typeof settings.muted === 'boolean') {
        muted = settings.muted;
      }
      applyBusGains(0.035);
      return this.exportSettings();
    },

    getState() {
      return {
        backend,
        unlocked,
        paused: isEffectivelyPaused(),
        explicitPaused,
        hiddenPaused,
        muted,
        feverMode,
        muffled,
        district,
        volumes: { ...volumes },
        filterFrequency: currentFilterHz,
        bgmPlaybackRate: currentBgmRate,
        activeVoices,
        loadedBuffers: Array.from(buffers.keys()),
        ambientActive: Boolean(ambientSession && !ambientSession.stopped),
        lastPlay: lastPlay ? { ...lastPlay } : null,
      };
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (
        visibilityHandler &&
        typeof globalThis !== 'undefined' &&
        globalThis.document &&
        typeof globalThis.document.removeEventListener === 'function'
      ) {
        globalThis.document.removeEventListener('visibilitychange', visibilityHandler);
        visibilityHandler = null;
      }
      for (const tid of cleanupTimers) {
        clearTimeout(tid);
      }
      cleanupTimers.clear();
      stopAmbientSession(0);
      stopWebAudioBgm();
      if (ctx) {
        safeDisconnect(bgmFeverFilter);
        safeDisconnect(bgmMuffleFilter);
        safeDisconnect(bgmGain);
        safeDisconnect(sfxGain);
        safeDisconnect(ambientMuffleFilter);
        safeDisconnect(ambientGain);
        safeDisconnect(masterGain);
        safeDisconnect(compressor);
        if (typeof ctx.close === 'function') {
          try {
            const p = ctx.close();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
        ctx = null;
      }
      if (fallbackBgm) {
        try {
          fallbackBgm.pause();
        } catch (_) {}
        fallbackBgm = null;
      }
      if (fallbackPools) {
        for (const key of Object.keys(fallbackPools)) {
          for (const el of fallbackPools[key].list) {
            try {
              el.pause();
            } catch (_) {}
          }
        }
        fallbackPools = null;
      }
      buffers.clear();
      bufferPromises.clear();
      noiseBuffers = null;
      activeVoices = 0;
    },
  };
}

export { createDefinitiveAudioManager as createAudioManager };
