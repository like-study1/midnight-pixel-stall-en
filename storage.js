// 《深夜像素排档：终极版 v4.0》3 槽多存档 + 双层事务自愈 + 跨设备存档码（纯 ESM，零第三方依赖）
// 特性：
// - 3 个独立存档槽（Slot 1 / 2 / 3）+ 独立全局偏好键（4 路音量 / muted / activeSlot / showKeyHints / focusMode）
// - localStorage 主槽 + _bak 备用槽先备后主双层事务写入，主槽截断/损坏自动由 _bak 自愈修复
// - 异步镜像至 IndexedDB（MidnightPixelStallDB），支持本地清理后自动恢复
// - 自动无损兼容迁移旧版 pixel_tavern_progress_v4 / v3 / v2 及独立版旧键到 Slot 1（仅当 Slot 1 为空）
// - 跨设备存档码（MPS4:<fnv1a32-hex>:<utf8-base64url>）导出/校验/防篡改导入 + .json 备份导出/导入

export const SLOT_IDS = Object.freeze([1, 2, 3]);
export const SAVE_CODE_PREFIX = 'MPS4:';
export const IDB_NAME = 'MidnightPixelStallDB';
export const IDB_VERSION = 1;
export const IDB_STORE = 'saves';

export const LEGACY_KEYS = Object.freeze([
  'pixel_tavern_progress_v4',
  'pixel_tavern_progress_v4_bak',
  'midnight_pixel_stall_save_v4',
  'pixel_tavern_progress_v3',
  'pixel_tavern_landing_progress_v2',
  'pixel_tavern_progress_v2',
]);

export const DEFAULT_PREFERENCES = Object.freeze({
  activeSlot: 1,
  volumes: Object.freeze({
    master: 0.85,
    bgm: 0.50,
    sfx: 0.85,
    ambient: 0.38,
  }),
  muted: false,
  showKeyHints: true,
  focusMode: false,
});

const VALID_DISTRICTS = new Set(['harbor', 'neon', 'canal', 'skyline']);
const MAX_CODE_LENGTH = 512 * 1024;
const MAX_JSON_BYTES = 512 * 1024;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64_ALPHABET.length; i++) {
    table[B64_ALPHABET.charCodeAt(i)] = i;
  }
  // Also accept standard Base64 '+' and '/'
  table['+'.charCodeAt(0)] = 62;
  table['/'.charCodeAt(0)] = 63;
  return table;
})();

function isPlainObject(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function clamp(v, min, max) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function normalizeSlotId(slotId, fallback = null) {
  const n = typeof slotId === 'number' ? slotId : typeof slotId === 'string' && /^\s*[123]\s*$/.test(slotId) ? Number(slotId.trim()) : NaN;
  if (n === 1 || n === 2 || n === 3) return n;
  return fallback;
}

function hasPrototypePollution(value, depth = 0) {
  if (depth > 20 || !value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasPrototypePollution(value[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasPrototypePollution(value[k], depth + 1)) return true;
  }
  return false;
}

function deepCloneSafe(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (_) {
    return null;
  }
}

// ==================== UTF-8 & Base64URL & FNV-1a ====================

function utf8Encode(str) {
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const out = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) out[i] = encoded.charCodeAt(i);
  return out;
}

function utf8Decode(bytes) {
  if (typeof TextDecoder === 'function') {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(bin));
}

function bytesToBase64Url(bytes) {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHABET[(triple >>> 18) & 63];
    out += B64_ALPHABET[(triple >>> 12) & 63];
    if (i + 1 < len) out += B64_ALPHABET[(triple >>> 6) & 63];
    if (i + 2 < len) out += B64_ALPHABET[triple & 63];
  }
  return out;
}

function base64UrlToBytes(input) {
  if (typeof input !== 'string' || input.length === 0) return null;
  const clean = input.replace(/=+$/, '');
  const rem = clean.length % 4;
  if (rem === 1) return null;

  const byteLen = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = i + 2 < clean.length ? clean.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < clean.length ? clean.charCodeAt(i + 3) : -1;

    if (c0 >= 128 || c1 >= 128 || (c2 >= 128) || (c3 >= 128)) return null;
    const v0 = B64_LOOKUP[c0];
    const v1 = B64_LOOKUP[c1];
    const v2 = c2 === -1 ? 0 : B64_LOOKUP[c2];
    const v3 = c3 === -1 ? 0 : B64_LOOKUP[c3];
    if (v0 < 0 || v1 < 0 || (c2 !== -1 && v2 < 0) || (c3 !== -1 && v3 < 0)) return null;

    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    out[outIdx++] = (triple >>> 16) & 0xff;
    if (c2 !== -1) out[outIdx++] = (triple >>> 8) & 0xff;
    if (c3 !== -1) out[outIdx++] = triple & 0xff;
  }

  return out;
}

/**
 * 标准 32 位 FNV-1a 校验和（返回 8 位小写十六进制字符串）
 */
export function fnv1a32(input) {
  const bytes = input instanceof Uint8Array ? input : utf8Encode(String(input));
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

// ==================== Snapshot Metadata & Strict Validation ====================

function formatCoinsCN(coins) {
  const n = Math.max(0, Math.floor(Number(coins) || 0));
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function extractSlotMeta(slotId, snapshot, updatedAt = Date.now()) {
  const sid = normalizeSlotId(slotId, 1);
  if (!snapshot || !isPlainObject(snapshot)) {
    return {
      slotId: sid,
      empty: true,
      shopName: '',
      chefName: '',
      day: 0,
      coins: 0,
      reputationStars: 0,
      currentDistrict: 'harbor',
      updatedAt: 0,
      version: '',
      label: `存档 ${sid}：空存档`,
    };
  }

  const customShop = typeof snapshot.customShopName === 'string' ? snapshot.customShopName.trim() : '';
  const directShop = typeof snapshot.shopName === 'string' ? snapshot.shopName.trim() : '';
  const plaque =
    typeof snapshot.plaquePrefix === 'string' && typeof snapshot.plaqueSuffix === 'string' && snapshot.plaquePrefix && snapshot.plaqueSuffix
      ? `${snapshot.plaquePrefix}·${snapshot.plaqueSuffix}`
      : '';
  const shopName = (customShop || directShop || plaque || '深夜像素排档').slice(0, 40);

  const rawChef = typeof snapshot.chefName === 'string' ? snapshot.chefName.trim() : '';
  const chefName = (rawChef || '深夜掌勺人').slice(0, 32);

  const day = Math.max(1, Math.min(99999, Math.floor(Number(snapshot.day) || 1)));
  const coins = Math.max(0, Math.min(1e9, Math.floor(Number(snapshot.coins) || 0)));
  const rawRep = Number(snapshot.reputationStars);
  const reputationStars = Number.isFinite(rawRep) && rawRep >= 0 ? Math.min(9999, Math.round(rawRep * 10) / 10) : 1;
  const currentDistrict = VALID_DISTRICTS.has(snapshot.currentDistrict) ? snapshot.currentDistrict : 'harbor';
  const version = String(snapshot.appVersion || snapshot.version || '4.0.0').slice(0, 24);
  const ts = typeof updatedAt === 'number' && Number.isFinite(updatedAt) && updatedAt > 0 ? Math.floor(updatedAt) : Date.now();

  return {
    slotId: sid,
    empty: false,
    shopName,
    chefName,
    day,
    coins,
    reputationStars,
    currentDistrict,
    updatedAt: ts,
    version,
    label: `存档 ${sid}：${shopName} · 第 ${day} 天 · ¥${formatCoinsCN(coins)}`,
  };
}

export function validateSnapshot(snapshot) {
  if (!isPlainObject(snapshot)) {
    return { ok: false, error: '存档快照不是合法对象' };
  }
  if (hasPrototypePollution(snapshot)) {
    return { ok: false, error: '存档包含非法原型键' };
  }

  // Must carry at least one recognizable game progress field
  const knownKeys = ['day', 'coins', 'totalCoins', 'version', 'unlockedDishes', 'hasFullSave', 'bestScore', 'upgrades'];
  const hasKnown = knownKeys.some((k) => Object.prototype.hasOwnProperty.call(snapshot, k));
  if (!hasKnown) {
    return { ok: false, error: '存档缺少必要游戏进度字段' };
  }

  const checkIntRange = (key, min, max) => {
    if (snapshot[key] === undefined) return null;
    const v = snapshot[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
      return `字段 ${key} 超出合法范围 (${min}..${max})`;
    }
    return null;
  };

  const rangeChecks = [
    checkIntRange('day', 1, 99999),
    checkIntRange('unlockedDay', 1, 99999),
    checkIntRange('coins', 0, 1e9),
    checkIntRange('totalCoins', 0, 1e9),
    checkIntRange('bestScore', 0, 1e9),
    checkIntRange('bestSingleDayRevenue', 0, 1e9),
    checkIntRange('servedTotal', 0, 1e9),
    checkIntRange('reputationStars', 0, 9999),
    checkIntRange('shopTier', 0, 20),
    checkIntRange('chefPages', 0, 1e6),
  ];
  for (const err of rangeChecks) {
    if (err) return { ok: false, error: err };
  }

  if (snapshot.version !== undefined) {
    const v = snapshot.version;
    const validVersion =
      (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 99) ||
      (typeof v === 'string' && v.length > 0 && v.length <= 24);
    if (!validVersion) {
      return { ok: false, error: '字段 version 格式非法' };
    }
  }

  if (snapshot.currentDistrict !== undefined) {
    if (typeof snapshot.currentDistrict !== 'string' || !VALID_DISTRICTS.has(snapshot.currentDistrict)) {
      return { ok: false, error: '字段 currentDistrict 不是合法分店标识' };
    }
  }

  if (snapshot.customShopName !== undefined && snapshot.customShopName !== null) {
    if (typeof snapshot.customShopName !== 'string' || snapshot.customShopName.length > 60) {
      return { ok: false, error: '字段 customShopName 非法或过长' };
    }
  }

  if (snapshot.chefName !== undefined && snapshot.chefName !== null) {
    if (typeof snapshot.chefName !== 'string' || snapshot.chefName.length > 48) {
      return { ok: false, error: '字段 chefName 非法或过长' };
    }
  }

  if (snapshot.unlockedDishes !== undefined) {
    if (!Array.isArray(snapshot.unlockedDishes) || snapshot.unlockedDishes.length > 200) {
      return { ok: false, error: '字段 unlockedDishes 必须是合法数组' };
    }
    for (let i = 0; i < snapshot.unlockedDishes.length; i++) {
      if (typeof snapshot.unlockedDishes[i] !== 'string' || snapshot.unlockedDishes[i].length > 64) {
        return { ok: false, error: '字段 unlockedDishes 包含非法菜品 ID' };
      }
    }
  }

  if (snapshot.customDishes !== undefined) {
    if (!Array.isArray(snapshot.customDishes) || snapshot.customDishes.length > 32) {
      return { ok: false, error: '字段 customDishes 超出允许数量' };
    }
  }

  if (snapshot.hiredStaff !== undefined) {
    if (!Array.isArray(snapshot.hiredStaff) || snapshot.hiredStaff.length > 50) {
      return { ok: false, error: '字段 hiredStaff 必须是合法数组' };
    }
  }

  if (snapshot.upgrades !== undefined && !isPlainObject(snapshot.upgrades)) {
    return { ok: false, error: '字段 upgrades 必须是合法对象' };
  }

  return { ok: true, error: null };
}

// ==================== Cross-Device Save Code Codec ====================

export function encodeSaveCode(snapshot, opts = {}) {
  const valid = validateSnapshot(snapshot);
  if (!valid.ok) return null;
  const updatedAt = typeof opts.updatedAt === 'number' && Number.isFinite(opts.updatedAt) ? Math.floor(opts.updatedAt) : Date.now();
  const payloadObj = {
    v: 4,
    t: updatedAt,
    d: snapshot,
  };
  let json;
  try {
    json = JSON.stringify(payloadObj);
  } catch (_) {
    return null;
  }
  const bytes = utf8Encode(json);
  if (bytes.length > MAX_JSON_BYTES) return null;
  const checksum = fnv1a32(bytes);
  const b64 = bytesToBase64Url(bytes);
  return `${SAVE_CODE_PREFIX}${checksum}:${b64}`;
}

export function decodeSaveCode(code) {
  if (typeof code !== 'string') {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码必须为字符串' };
  }
  const compact = code.replace(/\s+/g, '');
  if (!compact) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码为空' };
  }
  if (compact.length > MAX_CODE_LENGTH) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码长度超出限制' };
  }
  if (!compact.startsWith(SAVE_CODE_PREFIX)) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码格式不对，请确认复制完整' };
  }

  const rest = compact.slice(SAVE_CODE_PREFIX.length);
  const sepIdx = rest.indexOf(':');
  if (sepIdx !== 8) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码不完整，请重新复制' };
  }

  const expectedChecksum = rest.slice(0, 8).toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(expectedChecksum)) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码格式有误，请重新复制' };
  }

  const payloadB64 = rest.slice(9);
  if (!payloadB64) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码内容为空' };
  }

  const bytes = base64UrlToBytes(payloadB64);
  if (!bytes || bytes.length === 0) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码内容已损坏，无法读取' };
  }

  const actualChecksum = fnv1a32(bytes);
  if (actualChecksum !== expectedChecksum) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码已损坏或被改过，请重新复制' };
  }

  let jsonStr;
  try {
    jsonStr = utf8Decode(bytes);
  } catch (_) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码内容无法识别' };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (_) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码数据已损坏' };
  }

  if (!isPlainObject(parsed) || hasPrototypePollution(parsed)) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '存档码数据格式不对' };
  }
  if (parsed.v !== 4 || !isPlainObject(parsed.d)) {
    return { ok: false, snapshot: null, updatedAt: 0, error: '不支持这个版本的存档码' };
  }

  const vRes = validateSnapshot(parsed.d);
  if (!vRes.ok) {
    return { ok: false, snapshot: null, updatedAt: 0, error: `存档内容异常：${vRes.error}` };
  }

  const updatedAt = typeof parsed.t === 'number' && Number.isFinite(parsed.t) && parsed.t > 0 ? Math.floor(parsed.t) : Date.now();
  return {
    ok: true,
    snapshot: parsed.d,
    updatedAt,
    error: null,
  };
}

// ==================== Storage Backend Helpers ====================

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    get length() {
      return map.size;
    },
    key(idx) {
      return Array.from(map.keys())[idx] ?? null;
    },
  };
}

function sanitizePreferences(raw, fallback = DEFAULT_PREFERENCES) {
  const src = isPlainObject(raw) ? raw : {};
  const volSrc = isPlainObject(src.volumes) ? src.volumes : {};
  const fbVol = fallback.volumes || DEFAULT_PREFERENCES.volumes;
  return {
    activeSlot: normalizeSlotId(src.activeSlot, fallback.activeSlot || 1),
    volumes: {
      master: typeof volSrc.master === 'number' && Number.isFinite(volSrc.master) ? clamp(volSrc.master, 0, 1) : fbVol.master,
      bgm: typeof volSrc.bgm === 'number' && Number.isFinite(volSrc.bgm) ? clamp(volSrc.bgm, 0, 1) : fbVol.bgm,
      sfx: typeof volSrc.sfx === 'number' && Number.isFinite(volSrc.sfx) ? clamp(volSrc.sfx, 0, 1) : fbVol.sfx,
      ambient: typeof volSrc.ambient === 'number' && Number.isFinite(volSrc.ambient) ? clamp(volSrc.ambient, 0, 1) : fbVol.ambient,
    },
    muted: typeof src.muted === 'boolean' ? src.muted : Boolean(fallback.muted),
    showKeyHints: typeof src.showKeyHints === 'boolean' ? src.showKeyHints : fallback.showKeyHints !== false,
    focusMode: typeof src.focusMode === 'boolean' ? src.focusMode : Boolean(fallback.focusMode),
  };
}

function scoreLegacySnapshot(snap) {
  if (!isPlainObject(snap)) return -1;
  const day = Math.max(0, Number(snap.day) || 0);
  const totalCoins = Math.max(0, Number(snap.totalCoins) || 0);
  const coins = Math.max(0, Number(snap.coins) || 0);
  const served = Math.max(0, Number(snap.servedTotal) || 0);
  const dishes = Array.isArray(snap.unlockedDishes) ? snap.unlockedDishes.length : 0;
  return day * 10000 + totalCoins + coins * 0.5 + served * 25 + dishes * 500;
}

// ==================== Main Factory ====================

export function createDefinitiveStorage(options = {}) {
  const namespace = typeof options.namespace === 'string' && options.namespace.length > 0 ? options.namespace : 'mps4';
  const dbName = typeof options.dbName === 'string' && options.dbName.length > 0 ? options.dbName : IDB_NAME;

  let kv = null;
  let storageBackend = 'memory';
  if (options.localStorage && typeof options.localStorage.getItem === 'function') {
    kv = options.localStorage;
    storageBackend = 'custom';
  } else {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        const probe = `__${namespace}_probe__`;
        globalThis.localStorage.setItem(probe, '1');
        globalThis.localStorage.removeItem(probe);
        kv = globalThis.localStorage;
        storageBackend = 'localStorage';
      }
    } catch (_) {
      kv = null;
    }
  }
  if (!kv) {
    kv = createMemoryStorage();
    storageBackend = 'memory';
  }

  const idbFactory =
    options.indexedDB !== undefined
      ? options.indexedDB
      : typeof globalThis !== 'undefined' && globalThis.indexedDB
        ? globalThis.indexedDB
        : null;

  const slotKey = (id) => `${namespace}_slot_${id}`;
  const slotBakKey = (id) => `${namespace}_slot_${id}_bak`;
  const prefsKey = () => `${namespace}_prefs_v1`;
  const prefsBakKey = () => `${namespace}_prefs_v1_bak`;
  const migratedKey = () => `${namespace}_legacy_migrated_v1`;

  const repairedSlots = new Set();
  let pendingMirrorPromises = [];
  let idbDbPromise = null;
  let legacyMigrationResult = { migrated: false, sourceKey: null, summary: null };

  // ==================== Low-Level KV Safe Operations ====================

  function kvGet(key) {
    try {
      return kv.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function kvSet(key, value) {
    try {
      kv.setItem(key, value);
      return true;
    } catch (_) {
      return false;
    }
  }

  function kvRemove(key) {
    try {
      kv.removeItem(key);
      return true;
    } catch (_) {
      return false;
    }
  }

  function parseSlotRecord(raw, expectedSlotId) {
    if (typeof raw !== 'string' || raw.length < 2) return null;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return null;
    }
    if (!isPlainObject(parsed) || hasPrototypePollution(parsed)) return null;

    // Envelope format { formatVersion: 4, slotId, updatedAt, snapshot }
    let snapshot = null;
    let updatedAt = 0;
    if (isPlainObject(parsed.snapshot)) {
      snapshot = parsed.snapshot;
      updatedAt = typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : 0;
    } else {
      // Raw snapshot fallback
      snapshot = parsed;
      updatedAt = typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : 0;
    }

    const vRes = validateSnapshot(snapshot);
    if (!vRes.ok) return null;

    const meta = extractSlotMeta(expectedSlotId, snapshot, updatedAt || Date.now());
    return {
      formatVersion: 4,
      slotId: expectedSlotId,
      updatedAt: meta.updatedAt,
      version: meta.version,
      meta,
      snapshot,
    };
  }

  function serializeRecord(record) {
    try {
      const s = JSON.stringify(record);
      if (typeof s !== 'string' || s.length < 2 || s[0] !== '{' || s[s.length - 1] !== '}') {
        return null;
      }
      return s;
    } catch (_) {
      return null;
    }
  }

  // ==================== IndexedDB Mirror Layer ====================

  function openIdb() {
    if (!idbFactory || typeof idbFactory.open !== 'function') return Promise.resolve(null);
    if (idbDbPromise) return idbDbPromise;

    idbDbPromise = new Promise((resolve) => {
      try {
        const req = idbFactory.open(dbName, IDB_VERSION);
        req.onupgradeneeded = (ev) => {
          try {
            const db = (ev && ev.target && ev.target.result) || req.result;
            if (db && db.objectStoreNames && !db.objectStoreNames.contains(IDB_STORE)) {
              db.createObjectStore(IDB_STORE);
            }
          } catch (_) {}
        };
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => {
          idbDbPromise = null;
          resolve(null);
        };
      } catch (_) {
        idbDbPromise = null;
        resolve(null);
      }
    });
    return idbDbPromise;
  }

  function trackMirror(promise) {
    const wrapped = promise.catch(() => false);
    pendingMirrorPromises.push(wrapped);
    wrapped.finally(() => {
      const idx = pendingMirrorPromises.indexOf(wrapped);
      if (idx >= 0) pendingMirrorPromises.splice(idx, 1);
    });
    return wrapped;
  }

  function idbPut(key, value) {
    if (!idbFactory) return Promise.resolve(false);
    return trackMirror(
      openIdb().then((db) => {
        if (!db) return false;
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            const req = store.put(value, key);
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
            if (tx && typeof tx.onabort !== 'undefined') {
              tx.onabort = () => resolve(false);
            }
          } catch (_) {
            resolve(false);
          }
        });
      }),
    );
  }

  function idbDelete(key) {
    if (!idbFactory) return Promise.resolve(false);
    return trackMirror(
      openIdb().then((db) => {
        if (!db) return false;
        return new Promise((resolve) => {
          try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            const req = store.delete(key);
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
          } catch (_) {
            resolve(false);
          }
        });
      }),
    );
  }

  function idbGet(key) {
    if (!idbFactory) return Promise.resolve(null);
    return openIdb().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, 'readonly');
          const store = tx.objectStore(IDB_STORE);
          const req = store.get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    });
  }

  // ==================== Dual-Slot Transactional Slot CRUD ====================

  function writeSlotDual(sid, record) {
    const serialized = serializeRecord(record);
    if (!serialized) return false;
    // Transactional order: write backup first, then primary
    const bakOk = kvSet(slotBakKey(sid), serialized);
    const priOk = kvSet(slotKey(sid), serialized);
    void idbPut(`slot_${sid}`, serialized);
    return priOk || bakOk;
  }

  function loadSlotRecordInternal(slotId) {
    const sid = normalizeSlotId(slotId, null);
    if (!sid) return null;

    const priRaw = kvGet(slotKey(sid));
    const bakRaw = kvGet(slotBakKey(sid));
    const priRec = parseSlotRecord(priRaw, sid);
    const bakRec = parseSlotRecord(bakRaw, sid);

    if (priRec && bakRec) {
      if (bakRec.updatedAt > priRec.updatedAt) {
        // Backup is newer (crash happened after backup write, before primary write) -> heal primary
        const ser = serializeRecord(bakRec);
        if (ser) kvSet(slotKey(sid), ser);
        repairedSlots.add(sid);
        return { ...bakRec, repairedFromBackup: true };
      }
      return { ...priRec, repairedFromBackup: false };
    }

    if (priRec && !bakRec) {
      // Heal missing/corrupt backup from healthy primary
      const ser = serializeRecord(priRec);
      if (ser) kvSet(slotBakKey(sid), ser);
      return { ...priRec, repairedFromBackup: false };
    }

    if (!priRec && bakRec) {
      // Self-heal truncated/corrupted primary from healthy backup!
      const ser = serializeRecord(bakRec);
      if (ser) kvSet(slotKey(sid), ser);
      repairedSlots.add(sid);
      return { ...bakRec, repairedFromBackup: true };
    }

    return null;
  }

  function saveSlotInternal(slotId, snapshot, customUpdatedAt) {
    const sid = normalizeSlotId(slotId, null);
    if (!sid) {
      return { ok: false, slotId: null, meta: null, updatedAt: 0, error: '请选择存档 1、2 或 3' };
    }
    const vRes = validateSnapshot(snapshot);
    if (!vRes.ok) {
      return { ok: false, slotId: sid, meta: null, updatedAt: 0, error: vRes.error };
    }

    const cloned = deepCloneSafe(snapshot);
    if (!cloned) {
      return { ok: false, slotId: sid, meta: null, updatedAt: 0, error: '存档对象无法序列化' };
    }

    const updatedAt =
      typeof customUpdatedAt === 'number' && Number.isFinite(customUpdatedAt) && customUpdatedAt > 0
        ? Math.floor(customUpdatedAt)
        : Date.now();
    const meta = extractSlotMeta(sid, cloned, updatedAt);
    const record = {
      formatVersion: 4,
      slotId: sid,
      updatedAt,
      version: meta.version,
      meta,
      snapshot: cloned,
    };

    const ok = writeSlotDual(sid, record);
    return {
      ok,
      slotId: sid,
      meta,
      updatedAt,
      error: ok ? null : '本地存储写入失败（空间不足或权限受限）',
    };
  }

  // ==================== Global Preferences ====================

  function getPreferencesInternal() {
    const priRaw = kvGet(prefsKey());
    const bakRaw = kvGet(prefsBakKey());
    let priObj = null;
    let bakObj = null;

    try {
      if (priRaw) {
        const p = JSON.parse(priRaw);
        if (isPlainObject(p) && !hasPrototypePollution(p)) priObj = p;
      }
    } catch (_) {}

    try {
      if (bakRaw) {
        const b = JSON.parse(bakRaw);
        if (isPlainObject(b) && !hasPrototypePollution(b)) bakObj = b;
      }
    } catch (_) {}

    if (priObj && !bakObj) {
      kvSet(prefsBakKey(), JSON.stringify(priObj));
      return sanitizePreferences(priObj);
    }
    if (!priObj && bakObj) {
      kvSet(prefsKey(), JSON.stringify(bakObj));
      return sanitizePreferences(bakObj);
    }
    if (priObj && bakObj) {
      const chosen = (bakObj.updatedAt || 0) > (priObj.updatedAt || 0) ? bakObj : priObj;
      return sanitizePreferences(chosen);
    }
    return sanitizePreferences(DEFAULT_PREFERENCES);
  }

  function savePreferencesInternal(patch) {
    const current = getPreferencesInternal();
    const merged = sanitizePreferences(
      {
        ...current,
        ...(isPlainObject(patch) ? patch : {}),
        volumes: {
          ...current.volumes,
          ...(isPlainObject(patch) && isPlainObject(patch.volumes) ? patch.volumes : {}),
        },
      },
      current,
    );
    const payload = { ...merged, updatedAt: Date.now() };
    const serialized = serializeRecord(payload);
    if (serialized) {
      kvSet(prefsBakKey(), serialized);
      kvSet(prefsKey(), serialized);
      void idbPut('prefs', serialized);
    }
    return merged;
  }

  // ==================== Automatic Legacy Save Migration ====================

  function migrateLegacyIfNeeded() {
    if (kvGet(migratedKey())) {
      return { migrated: false, sourceKey: null, summary: null };
    }
    // Only migrate if Slot 1 is currently empty
    const existingSlot1 = loadSlotRecordInternal(1);
    if (existingSlot1) {
      kvSet(migratedKey(), JSON.stringify({ skipped: true, reason: 'slot1_occupied', at: Date.now() }));
      return { migrated: false, sourceKey: null, summary: null };
    }

    let bestCandidate = null;
    let bestScore = -1;
    let bestKey = null;

    for (let i = 0; i < LEGACY_KEYS.length; i++) {
      const key = LEGACY_KEYS[i];
      const raw = kvGet(key);
      if (typeof raw !== 'string' || raw.length < 2) continue;
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        continue;
      }
      if (!isPlainObject(parsed) || hasPrototypePollution(parsed)) continue;
      const candidate = isPlainObject(parsed.snapshot) ? parsed.snapshot : parsed;
      const vRes = validateSnapshot(candidate);
      if (!vRes.ok) continue;

      // Priority tie-breaker favors newer legacy versions (earlier in LEGACY_KEYS)
      const score = scoreLegacySnapshot(candidate) + (LEGACY_KEYS.length - i) * 0.01;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
        bestKey = key;
      }
    }

    if (!bestCandidate) {
      return { migrated: false, sourceKey: null, summary: null };
    }

    const res = saveSlotInternal(1, bestCandidate);
    if (res.ok) {
      kvSet(migratedKey(), JSON.stringify({ migrated: true, sourceKey: bestKey, at: Date.now() }));
      legacyMigrationResult = { migrated: true, sourceKey: bestKey, summary: res.meta };
      return legacyMigrationResult;
    }
    return { migrated: false, sourceKey: null, summary: null };
  }

  // ==================== IndexedDB Hydration ====================

  async function hydrateFromIndexedDB() {
    if (!idbFactory) {
      return { ok: false, restoredSlots: [], restoredPrefs: false };
    }
    const restoredSlots = [];
    let restoredPrefs = false;

    for (const sid of SLOT_IDS) {
      const raw = await idbGet(`slot_${sid}`);
      if (typeof raw !== 'string') continue;
      const idbRec = parseSlotRecord(raw, sid);
      if (!idbRec) continue;

      const localRec = loadSlotRecordInternal(sid);
      if (!localRec || idbRec.updatedAt > localRec.updatedAt) {
        const ser = serializeRecord(idbRec);
        if (ser) {
          kvSet(slotBakKey(sid), ser);
          kvSet(slotKey(sid), ser);
          restoredSlots.push(sid);
        }
      }
    }

    const rawPrefs = await idbGet('prefs');
    if (typeof rawPrefs === 'string' && !kvGet(prefsKey()) && !kvGet(prefsBakKey())) {
      try {
        const parsed = JSON.parse(rawPrefs);
        if (isPlainObject(parsed) && !hasPrototypePollution(parsed)) {
          kvSet(prefsBakKey(), rawPrefs);
          kvSet(prefsKey(), rawPrefs);
          restoredPrefs = true;
        }
      } catch (_) {}
    }

    return { ok: true, restoredSlots, restoredPrefs };
  }

  // Auto-run non-destructive legacy migration on startup (unless disabled)
  if (options.autoMigrate !== false) {
    legacyMigrationResult = migrateLegacyIfNeeded();
  }

  // ==================== Public API ====================

  const api = {
    SLOT_IDS,

    saveSlot(slotId, snapshot) {
      const sid = slotId === undefined ? api.getActiveSlot() : slotId;
      return saveSlotInternal(sid, snapshot);
    },

    loadSlot(slotId) {
      const sid = slotId === undefined ? api.getActiveSlot() : slotId;
      const rec = loadSlotRecordInternal(sid);
      return rec ? deepCloneSafe(rec.snapshot) : null;
    },

    loadSlotRecord(slotId) {
      const sid = slotId === undefined ? api.getActiveSlot() : slotId;
      const rec = loadSlotRecordInternal(sid);
      if (!rec) return null;
      return {
        ...rec,
        meta: { ...rec.meta },
        snapshot: deepCloneSafe(rec.snapshot),
      };
    },

    getSlotMeta(slotId) {
      const sid = normalizeSlotId(slotId, 1);
      const rec = loadSlotRecordInternal(sid);
      return rec ? { ...rec.meta } : extractSlotMeta(sid, null, 0);
    },

    listSlots() {
      return SLOT_IDS.map((sid) => api.getSlotMeta(sid));
    },

    deleteSlot(slotId) {
      const sid = normalizeSlotId(slotId, null);
      if (!sid) return false;
      kvRemove(slotKey(sid));
      kvRemove(slotBakKey(sid));
      void idbDelete(`slot_${sid}`);
      if (sid === 1 && !kvGet(migratedKey())) {
        // Prevent legacy resurrection after intentional Slot 1 reset
        kvSet(migratedKey(), JSON.stringify({ deletedSlot1: true, at: Date.now() }));
      }
      return true;
    },

    copySlot(fromSlotId, toSlotId) {
      const fromId = normalizeSlotId(fromSlotId, null);
      const toId = normalizeSlotId(toSlotId, null);
      if (!fromId || !toId) {
        return { ok: false, error: '请选择有效的存档' };
      }
      const rec = loadSlotRecordInternal(fromId);
      if (!rec) {
        return { ok: false, error: `存档 ${fromId} 是空的，无法复制` };
      }
      return saveSlotInternal(toId, rec.snapshot);
    },

    getActiveSlot() {
      return getPreferencesInternal().activeSlot;
    },

    setActiveSlot(slotId) {
      const sid = normalizeSlotId(slotId, null);
      if (!sid) return api.getActiveSlot();
      savePreferencesInternal({ activeSlot: sid });
      return sid;
    },

    loadActiveProgress() {
      return api.loadSlot(api.getActiveSlot());
    },

    saveActiveProgress(snapshot) {
      return api.saveSlot(api.getActiveSlot(), snapshot);
    },

    getPreferences() {
      return getPreferencesInternal();
    },

    savePreferences(patch) {
      return savePreferencesInternal(patch);
    },

    updatePreferences(patch) {
      return savePreferencesInternal(patch);
    },

    exportSaveCode(slotId) {
      const sid = slotId === undefined ? api.getActiveSlot() : normalizeSlotId(slotId, null);
      if (!sid) return null;
      const rec = loadSlotRecordInternal(sid);
      if (!rec) return null;
      return encodeSaveCode(rec.snapshot, { updatedAt: rec.updatedAt });
    },

    previewSaveCode(code) {
      const decoded = decodeSaveCode(code);
      if (!decoded.ok) {
        return { ok: false, summary: null, error: decoded.error };
      }
      return {
        ok: true,
        summary: extractSlotMeta(api.getActiveSlot(), decoded.snapshot, decoded.updatedAt),
        error: null,
      };
    },

    importSaveCode(code, targetSlotId) {
      const sid = targetSlotId === undefined ? api.getActiveSlot() : normalizeSlotId(targetSlotId, null);
      if (!sid) {
        return { ok: false, slotId: null, summary: null, snapshot: null, error: '请选择要恢复到存档 1、2 或 3' };
      }
      const decoded = decodeSaveCode(code);
      if (!decoded.ok) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: decoded.error };
      }
      const saved = saveSlotInternal(sid, decoded.snapshot, decoded.updatedAt);
      if (!saved.ok) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: saved.error };
      }
      return {
        ok: true,
        slotId: sid,
        summary: saved.meta,
        snapshot: deepCloneSafe(decoded.snapshot),
        error: null,
      };
    },

    exportSaveFileJson(slotId) {
      const sid = slotId === undefined ? api.getActiveSlot() : normalizeSlotId(slotId, null);
      if (!sid) return null;
      const rec = loadSlotRecordInternal(sid);
      if (!rec) return null;
      const snapJson = JSON.stringify(rec.snapshot);
      const checksum = fnv1a32(snapJson);
      const doc = {
        app: 'MidnightPixelStallDefinitive',
        format: 'MPS4_JSON_BACKUP',
        formatVersion: 4,
        exportedAt: new Date(rec.updatedAt).toISOString(),
        slotId: sid,
        checksum,
        summary: rec.meta,
        snapshot: rec.snapshot,
      };
      return JSON.stringify(doc, null, 2);
    },

    importSaveFileJson(jsonText, targetSlotId) {
      const sid = targetSlotId === undefined ? api.getActiveSlot() : normalizeSlotId(targetSlotId, null);
      if (!sid) {
        return { ok: false, slotId: null, summary: null, snapshot: null, error: '请选择要恢复到存档 1、2 或 3' };
      }
      if (typeof jsonText !== 'string' || !jsonText.trim()) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: '备份文件内容为空' };
      }
      if (jsonText.length > MAX_JSON_BYTES * 2) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: '备份文件太大，无法读取' };
      }
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (_) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: '备份文件已损坏，无法读取' };
      }
      if (!isPlainObject(parsed) || hasPrototypePollution(parsed)) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: '备份文件格式不对' };
      }

      let snapshot = null;
      if (parsed.format === 'MPS4_JSON_BACKUP' && isPlainObject(parsed.snapshot)) {
        if (typeof parsed.checksum === 'string') {
          const expected = parsed.checksum.toLowerCase();
          const actual = fnv1a32(JSON.stringify(parsed.snapshot));
          if (actual !== expected) {
            return { ok: false, slotId: sid, summary: null, snapshot: null, error: '备份文件已损坏或被改过，无法恢复' };
          }
        }
        snapshot = parsed.snapshot;
      } else {
        snapshot = parsed;
      }

      const vRes = validateSnapshot(snapshot);
      if (!vRes.ok) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: `备份文件数据异常：${vRes.error}` };
      }
      const saved = saveSlotInternal(sid, snapshot);
      if (!saved.ok) {
        return { ok: false, slotId: sid, summary: null, snapshot: null, error: saved.error };
      }
      return {
        ok: true,
        slotId: sid,
        summary: saved.meta,
        snapshot: deepCloneSafe(snapshot),
        error: null,
      };
    },

    importAny(rawText, targetSlotId) {
      if (typeof rawText !== 'string' || !rawText.trim()) {
        return { ok: false, slotId: normalizeSlotId(targetSlotId, api.getActiveSlot()), summary: null, snapshot: null, error: '导入内容为空' };
      }
      const trimmed = rawText.trim();
      if (trimmed.startsWith(SAVE_CODE_PREFIX)) {
        return api.importSaveCode(trimmed, targetSlotId);
      }
      return api.importSaveFileJson(trimmed, targetSlotId);
    },

    migrateLegacyIfNeeded,
    hydrateFromIndexedDB,

    async flushMirror() {
      if (pendingMirrorPromises.length === 0) return true;
      await Promise.all([...pendingMirrorPromises]);
      return true;
    },

    getDiagnostics() {
      return {
        storageBackend,
        hasIndexedDB: Boolean(idbFactory),
        repairedSlots: Array.from(repairedSlots),
        legacyMigration: { ...legacyMigrationResult },
        activeSlot: api.getActiveSlot(),
      };
    },
  };

  return api;
}
