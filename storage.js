// 《深夜像素排档》v2.6 通用本地存档管理器（localStorage，兼容无存储环境安全降级）

const STORAGE_KEY = 'midnight_pixel_stall_save_v4';

export function loadProgress() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : null;
  } catch (_) {
    return null;
  }
}

export function saveProgress(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch (_) {
    // 无痕模式或受限 iframe 下忽略写入异常
  }
}

export function clearProgress() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (_) {}
}
