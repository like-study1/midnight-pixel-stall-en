// 《深夜像素排档》v2.6 通用 H5 离线音频管理器（纯标准 HTML5 Audio，零平台 SDK 依赖）

const SFX_CONFIG = [
  ['pour', 0.78, 2],
  ['perfect', 0.85, 2],
  ['sizzle', 0.72, 2],
  ['bell', 0.82, 2],
  ['serve', 0.80, 2],
  ['refill', 0.80, 2],
  ['coin', 0.85, 2],
  ['clean', 0.74, 2],
  ['trash', 0.80, 2],
  ['warn', 0.68, 1],
  ['finish', 0.86, 1],
];

function createTrack(src, volume, loop) {
  const audio = new Audio();
  audio.preload = 'auto';
  audio.loop = loop;
  audio.volume = volume;
  audio.src = src;
  return audio;
}

export function createAudioManager() {
  let unlocked = false;
  let paused = false;
  let muted = false;
  let bgm = null;
  let pools = null;

  function ensureInit() {
    if (pools) return;
    try {
      bgm = createTrack('./assets/audio/bgm.mp3', 0.40, true);
      pools = {};
      for (const [name, volume, size] of SFX_CONFIG) {
        const list = [];
        for (let i = 0; i < size; i++) {
          list.push(createTrack(`./assets/audio/${name}.mp3`, volume, false));
        }
        pools[name] = { list, cursor: 0 };
      }
    } catch (_) {
      pools = {};
    }
  }

  function safePlay(player) {
    if (!player) return;
    try {
      const p = player.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  function safePause(player) {
    if (!player) return;
    try {
      player.pause();
    } catch (_) {}
  }

  function syncBgm() {
    if (!bgm) return;
    if (!unlocked || paused || muted) {
      safePause(bgm);
      return;
    }
    safePlay(bgm);
  }

  return {
    unlock() {
      if (!unlocked) {
        unlocked = true;
        ensureInit();
      }
      syncBgm();
    },
    play(name) {
      if (!unlocked || paused || muted) return;
      ensureInit();
      const pool = pools && pools[name];
      if (!pool || !pool.list.length) return;
      const player = pool.list[pool.cursor];
      pool.cursor = (pool.cursor + 1) % pool.list.length;
      try {
        player.currentTime = 0;
      } catch (_) {}
      safePlay(player);
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      syncBgm();
    },
    isMuted() {
      return muted;
    },
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused && pools) {
        for (const key of Object.keys(pools)) {
          for (const player of pools[key].list) safePause(player);
        }
      }
      syncBgm();
    },
  };
}
