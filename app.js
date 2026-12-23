/**
 * 《深夜像素排档：终极版 v4.0》页面壳层与双端界面控制器
 * 100% 离线自包含（零第三方依赖、零外网请求）
 */

import {
  GAME_TITLE,
  APP_VERSION,
  SHOP_TIERS,
  PLAQUE_PREFIXES,
  PLAQUE_SUFFIXES,
  DISTRICTS,
  DISTRICT_MAP,
  formatPlaqueName,
  getTodayDateKey,
} from './core/config.js';
import { ATLAS_META } from './core/atlas-meta.js';
import { createRestaurantGame, renderHighResPoster } from './core/engine.js';
import { createDefinitiveAudioManager } from './audio.js';
import { createDefinitiveStorage } from './storage.js';

const W = 720;
const H = 1560;
const UI_SYNC_INTERVAL_MS = 220;

document.title = `${GAME_TITLE} · 终极版 v${APP_VERSION}`;

// ==================== DOM References ====================

const $ = (id) => document.getElementById(id);

const els = {
  stageViewport: $('stage-viewport'),
  canvas: $('game-canvas'),
  toastBar: $('toast-bar'),

  // Marquee & Focus
  marqueeStatus: $('marquee-status'),
  btnQuickMute: $('btn-quick-mute'),
  marqueeMuteLabel: $('marquee-mute-label'),
  btnToggleFocus: $('btn-toggle-focus'),
  btnExitFocus: $('btn-exit-focus'),

  // Mobile Topbar
  mBtnRename: $('m-btn-rename'),
  mShopName: $('m-shop-name'),
  mBtnDaily: $('m-btn-daily'),
  mBtnSaves: $('m-btn-saves'),
  mBtnPoster: $('m-btn-poster'),
  mBtnHub: $('m-btn-hub'),

  // Left Wing
  uiSlotPill: $('ui-slot-pill'),
  signboardPlaque: $('signboard-plaque'),
  uiShopName: $('ui-shop-name'),
  uiChefName: $('ui-chef-name'),
  uiShopTier: $('ui-shop-tier'),
  uiStatDay: $('ui-stat-day'),
  uiStatCoins: $('ui-stat-coins'),
  uiStatStars: $('ui-stat-stars'),
  btnOpenRename: $('btn-open-rename'),
  btnDicePlaque: $('btn-dice-plaque'),
  uiModeBadge: $('ui-mode-badge'),
  btnModeStory: $('btn-mode-story'),
  btnModeDaily: $('btn-mode-daily'),
  uiDailySub: $('ui-daily-sub'),
  uiDailyDate: $('ui-daily-date'),
  btnModePoster: $('btn-mode-poster'),
  uiSlotList: $('ui-slot-list'),
  btnOpenSaves: $('btn-open-saves'),

  // Right Wing
  uiWeatherPill: $('ui-weather-pill'),
  uiDistrictName: $('ui-district-name'),
  uiNightClock: $('ui-night-clock'),
  uiBuffBanner: $('ui-buff-banner'),
  uiBuffText: $('ui-buff-text'),
  uiTelegraphLog: $('ui-telegraph-log'),
  btnLowPower: $('btn-lowpower'),
  btnMuteMixer: $('btn-mute-mixer'),
  volMaster: $('vol-master'),
  volMasterVal: $('vol-master-val'),
  volBgm: $('vol-bgm'),
  volBgmVal: $('vol-bgm-val'),
  volSfx: $('vol-sfx'),
  volSfxVal: $('vol-sfx-val'),
  volAmbient: $('vol-ambient'),
  volAmbientVal: $('vol-ambient-val'),
  uiComboPill: $('ui-combo-pill'),
  uiQuestTitle: $('ui-quest-title'),
  uiQuestRatio: $('ui-quest-ratio'),
  uiQuestBar: $('ui-quest-bar'),
  uiAchCount: $('ui-ach-count'),
  uiDexCount: $('ui-dex-count'),
  uiLabCount: $('ui-lab-count'),
  chkKeyHints: $('chk-key-hints'),
  btnDownloadPoster: $('btn-download-poster'),

  // Modal: Text Input
  modalText: $('modal-text-input'),
  textModalTitle: $('text-modal-title'),
  textModalDesc: $('text-modal-desc'),
  textInputLabel1: $('text-input-label-1'),
  textInputPrimary: $('text-input-primary'),
  btnModalDice: $('btn-modal-dice'),
  textFieldSecondary: $('text-field-secondary'),
  textInputLabel2: $('text-input-label-2'),
  textInputSecondary: $('text-input-secondary'),
  textModalError: $('text-modal-error'),
  btnTextClear: $('btn-text-clear'),
  btnTextConfirm: $('btn-text-confirm'),

  // Modal: Saves
  modalSaves: $('modal-saves'),
  savesModalSlots: $('saves-modal-slots'),
  importTargetSlot: $('import-target-slot'),
  saveCodeBox: $('save-code-box'),
  btnCopyCode: $('btn-copy-code'),
  btnImportCode: $('btn-import-code'),
  btnImportFile: $('btn-import-file'),
  fileImportSave: $('file-import-save'),
  saveCodeMsg: $('save-code-msg'),

  // Modal: Mobile Settings
  modalMobileHub: $('modal-mobile-hub'),
  mBtnMute: $('m-btn-mute'),
  mVolMaster: $('m-vol-master'),
  mVolMasterVal: $('m-vol-master-val'),
  mVolBgm: $('m-vol-bgm'),
  mVolBgmVal: $('m-vol-bgm-val'),
  mVolSfx: $('m-vol-sfx'),
  mVolSfxVal: $('m-vol-sfx-val'),
  mVolAmbient: $('m-vol-ambient'),
  mVolAmbientVal: $('m-vol-ambient-val'),
  mHubDistrict: $('m-hub-district'),
  mHubStatus: $('m-hub-status'),
  mHubRename: $('m-hub-rename'),
  mHubDice: $('m-hub-dice'),
  mHubSaves: $('m-hub-saves'),
  mHubDaily: $('m-hub-daily'),
  mHubPoster: $('m-hub-poster'),
  mHubLowPower: $('m-hub-lowpower'),

  // Modal: Poster
  modalPoster: $('modal-poster'),
  posterPreviewCanvas: $('poster-preview-canvas'),
  btnPosterRefresh: $('btn-poster-refresh'),
  btnPosterSave: $('btn-poster-save'),
};

const ctx = els.canvas.getContext('2d');
const view = { dpr: 1, scale: 1, ox: 0, oy: 0 };
const assets = {
  atlas: null,
  bg: null,
  meta: ATLAS_META,
  fontFamily: '"DefinitiveFont", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
};

// ==================== Storage & Audio Init ====================

const storage = createDefinitiveStorage();
const initialPrefs = storage.getPreferences();

const audio = createDefinitiveAudioManager({
  basePath: './assets/audio',
  storage,
  autoVisibility: false,
  onChange() {
    syncAudioControlsUI();
  },
});

// ==================== Shell State ====================

let game = null;
let activeDistrictId = 'harbor';
let bgRequestToken = 0;
let paused = Boolean(document.hidden);
let frameId = null;
let lastFrameMs = 0;
let lastRenderMs = 0;
let lastUiSyncMs = 0;
let canvasMuffled = false;
let toastTimer = null;
let activeTextModalCtx = null;
let deleteConfirmSlot = null;
let deleteConfirmTimer = null;
let lastRenderedLogSig = '';
let lastSlotListSig = '';

const OPEN_MODALS = new Set();

function isHtmlModalOpen() {
  return OPEN_MODALS.size > 0;
}

function syncAudioMuffle() {
  audio.setMuffled(Boolean(canvasMuffled || isHtmlModalOpen()));
}

function formatCoins(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  return `¥${v.toLocaleString('zh-CN')}`;
}

function formatTimeShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function setTextIfChanged(el, text) {
  if (!el) return;
  const s = String(text);
  if (el.textContent !== s) el.textContent = s;
}

function showToast(msg, durationMs = 2600) {
  if (!els.toastBar || !msg) return;
  els.toastBar.textContent = msg;
  els.toastBar.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toastBar.hidden = true;
    toastTimer = null;
  }, durationMs);
}

function flashElement(el) {
  if (!el) return;
  el.classList.remove('is-flash');
  void el.offsetWidth;
  el.classList.add('is-flash');
}

// ==================== Asset Loading (Single Active District BG) ====================

function preloadAtlas() {
  const img = new Image();
  img.onload = () => {
    assets.atlas = img;
    if (!paused) renderFrame();
  };
  img.src = './assets/sprites/pixel-atlas.png';
}

function loadDistrictBg(districtId) {
  const dist = DISTRICT_MAP[districtId] || DISTRICTS[0];
  const nextId = dist.id;
  activeDistrictId = nextId;
  document.body.dataset.district = nextId;
  audio.setDistrict(nextId);

  const bgUrl = `./assets/sprites/${dist.bgKey || 'tavern-bg'}.png`;
  const token = ++bgRequestToken;
  const nextImg = new Image();

  nextImg.onload = () => {
    if (token !== bgRequestToken) {
      nextImg.onload = null;
      nextImg.onerror = null;
      nextImg.src = '';
      return;
    }
    const prevImg = assets.bg;
    assets.bg = nextImg;
    if (prevImg && prevImg !== nextImg) {
      prevImg.onload = null;
      prevImg.onerror = null;
      prevImg.src = '';
    }
    if (!paused) renderFrame();
  };
  nextImg.onerror = () => {
    nextImg.onload = null;
    nextImg.onerror = null;
  };
  nextImg.src = bgUrl;
}

async function loadGameFont() {
  if (typeof FontFace !== 'function' || !document.fonts) return;
  try {
    const face = await new FontFace('DefinitiveFont', 'url(./fonts/NotoSansSC-Definitive.ttf)').load();
    document.fonts.add(face);
    if (!paused) renderFrame();
  } catch (_) {}
}

// ==================== Canvas Sizing & Rendering ====================

function getSafeBox() {
  return { left: 16, top: 18, right: W - 16, bottom: H - 22 };
}

function applyCanvasSize() {
  const rect = els.stageViewport.getBoundingClientRect();
  const vw = Math.max(1, Math.round(rect.width || window.innerWidth || W));
  const vh = Math.max(1, Math.round(rect.height || window.innerHeight || H));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(1, Math.round(vw * dpr));
  const ch = Math.max(1, Math.round(vh * dpr));
  if (els.canvas.width !== cw || els.canvas.height !== ch || view.dpr !== dpr) {
    els.canvas.width = cw;
    els.canvas.height = ch;
    view.dpr = dpr;
  }
  view.scale = Math.min(els.canvas.width / W, els.canvas.height / H);
  view.ox = Math.floor((els.canvas.width - W * view.scale) / 2);
  view.oy = Math.floor((els.canvas.height - H * view.scale) / 2);
  if (game) {
    game.setViewport(W, H, getSafeBox());
  }
}

function drawLetterboxBackdrop() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const cw = els.canvas.width;
  const ch = els.canvas.height;
  const splitY = Math.floor(ch * 0.46);
  ctx.fillStyle = '#101528';
  ctx.fillRect(0, 0, cw, splitY);
  ctx.fillStyle = '#1c1018';
  ctx.fillRect(0, splitY, cw, ch - splitY);

  if (assets.bg && assets.bg.width > 16 && assets.bg.height > 0 && view.ox > 0) {
    const bw = assets.bg.width;
    const bh = assets.bg.height;
    const leftW = Math.ceil(view.ox) + 2;
    const rightX = Math.floor(view.ox + W * view.scale) - 2;
    const rightW = Math.max(0, cw - rightX);
    ctx.drawImage(assets.bg, 0, 0, 10, bh, 0, 0, leftW, ch);
    if (rightW > 0) {
      ctx.drawImage(assets.bg, bw - 10, 0, 10, bh, rightX, 0, rightW, ch);
    }
  }
}

function renderFrame() {
  if (!game) return;
  drawLetterboxBackdrop();
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  ctx.imageSmoothingEnabled = false;
  game.render(ctx, W, H, getSafeBox(), assets);
}

function pointerToDesign(e) {
  const rect = els.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const ux = (e.clientX - rect.left) / rect.width;
  const uy = (e.clientY - rect.top) / rect.height;
  return {
    x: (ux * els.canvas.width - view.ox) / view.scale,
    y: (uy * els.canvas.height - view.oy) / view.scale,
  };
}

// ==================== Engine Lifecycle & Event Bridge ====================

function persistActiveSlot(snapshot) {
  if (!game) return;
  const snap = snapshot || game.exportProgress();
  if (!snap) return;
  storage.saveActiveProgress(snap);
}

function initGameInstance(initialSave, suppressAutoNotice = false) {
  const prefs = storage.getPreferences();
  const saveCopy = initialSave ? JSON.parse(JSON.stringify(initialSave)) : null;

  game = createRestaurantGame({
    mode: 'full',
    initialSave: saveCopy,
    suppressAutoNotice,
    fontFamily: assets.fontFamily,
    onSfx(name, opts) {
      audio.play(name, opts);
    },
    onSave(snapshot) {
      persistActiveSlot(snapshot);
      refreshSlotMiniList();
    },
    onEvent(type, payload) {
      handleEngineEvent(type, payload || {});
    },
  });

  if (typeof prefs.muted === 'boolean') {
    game.state.muted = prefs.muted;
  }
  if (typeof prefs.showKeyHints === 'boolean' && typeof game.setShowKeyHints === 'function') {
    const isDesktop = window.innerWidth > 960;
    game.setShowKeyHints(isDesktop ? prefs.showKeyHints : false);
  }

  canvasMuffled = Boolean(game.state.modal);
  syncAudioMuffle();

  const distId = (game.state && game.state.currentDistrict) || 'harbor';
  loadDistrictBg(distId);
  document.body.dataset.fever = String(Boolean(game.state && game.state.feverActive));

  applyCanvasSize();
  renderFrame();
  syncDashboardUI(true);
  refreshSlotMiniList(true);
}

function handleEngineEvent(type, payload) {
  switch (type) {
    case 'request_text_input':
      openEngineTextInputModal(payload);
      break;

    case 'district_change': {
      const distId = payload.districtId || (game && game.state.currentDistrict) || 'harbor';
      loadDistrictBg(distId);
      syncDashboardUI(true);
      break;
    }

    case 'fever_start':
      audio.setFeverMode(true);
      document.body.dataset.fever = 'true';
      syncDashboardUI(true);
      break;

    case 'fever_end':
      audio.setFeverMode(false);
      document.body.dataset.fever = 'false';
      syncDashboardUI(true);
      break;

    case 'modal_change':
      canvasMuffled = Boolean(payload.muffled ?? payload.isMuffled ?? payload.modal);
      syncAudioMuffle();
      syncDashboardUI(true);
      break;

    case 'toggle_mute':
      audio.setMuted(Boolean(payload.muted));
      syncAudioControlsUI();
      break;

    case 'toggle_low_power':
      syncLowPowerUI();
      break;

    case 'key_hints_changed':
      if (els.chkKeyHints) els.chkKeyHints.checked = Boolean(payload.showKeyHints);
      storage.savePreferences({ showKeyHints: Boolean(payload.showKeyHints) });
      break;

    case 'poster_download':
      downloadHighResPoster({ skipShutterSfx: true });
      break;

    case 'save_checkpoint':
      persistActiveSlot();
      refreshSlotMiniList();
      break;

    case 'shop_name_changed':
    case 'chef_name_changed':
    case 'plaque_changed':
      persistActiveSlot();
      syncDashboardUI(true);
      refreshSlotMiniList(true);
      break;

    case 'boss_intro':
      showToast(`美食大考开启：${payload.name || '美食大考'}`);
      syncDashboardUI(true);
      break;

    case 'boss_cleared':
      showToast(`大考通关！首通奖金 +¥${payload.reward || 0}`);
      persistActiveSlot();
      syncDashboardUI(true);
      break;

    case 'campaign_victory':
      showToast('恭喜登顶食神！解锁烟花庆典与无尽营业！', 3400);
      persistActiveSlot();
      syncDashboardUI(true);
      break;

    case 'daily_challenge_start':
      showToast(`每日挑战开始（${payload.dateKey || getTodayDateKey()}）`);
      syncDashboardUI(true);
      break;

    case 'daily_challenge_complete':
      showToast(`每日挑战完赛：¥${payload.score || 0}（${payload.rank || 'A'} 级）`, 3200);
      persistActiveSlot();
      syncDashboardUI(true);
      break;

    case 'daily_challenge_exit':
      showToast('已返回剧情营业排档');
      syncDashboardUI(true);
      break;

    case 'day_complete':
    case 'day_start':
      persistActiveSlot();
      syncDashboardUI(true);
      refreshSlotMiniList(true);
      break;

    default:
      break;
  }
}

// ==================== High-Res Keepsake Poster ====================

function renderPosterToCanvas(targetCanvas) {
  if (!game) return null;
  const c = targetCanvas || document.createElement('canvas');
  c.width = 1080;
  c.height = 1920;
  renderHighResPoster(c, game.state, assets);
  return c;
}

function downloadHighResPoster(opts = {}) {
  if (!game) return false;
  audio.unlock();
  if (!opts.skipShutterSfx) {
    audio.play('shutter');
  }
  const posterCanvas = renderPosterToCanvas(els.posterPreviewCanvas || document.createElement('canvas'));
  if (!posterCanvas) return false;

  const t = game.getTelemetry();
  const safeName = String(t.shopName || '深夜像素排档').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 16);
  const filename = `深夜像素排档-${safeName}-${getTodayDateKey()}.png`;

  const triggerHref = (href, revokeLater) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (revokeLater) {
      setTimeout(() => URL.revokeObjectURL(href), 10000);
    }
  };

  if (typeof posterCanvas.toBlob === 'function') {
    posterCanvas.toBlob((blob) => {
      if (blob) {
        triggerHref(URL.createObjectURL(blob), true);
      } else {
        triggerHref(posterCanvas.toDataURL('image/png'), false);
      }
    }, 'image/png');
  } else {
    triggerHref(posterCanvas.toDataURL('image/png'), false);
  }
  showToast('已保存排档纪念图');
  return true;
}

function openPosterModal() {
  if (!game) return;
  audio.unlock();
  audio.play('shutter');
  renderPosterToCanvas(els.posterPreviewCanvas);
  openHtmlModal('modal-poster');
}

// ==================== HTML Modal Management ====================

function openHtmlModal(id) {
  const el = $(id);
  if (!el) return;
  el.hidden = false;
  OPEN_MODALS.add(id);
  syncAudioMuffle();
}

function closeHtmlModal(id) {
  const el = $(id);
  if (!el) return;
  el.hidden = true;
  OPEN_MODALS.delete(id);
  if (id === 'modal-text-input') {
    activeTextModalCtx = null;
  }
  if (id === 'modal-saves') {
    deleteConfirmSlot = null;
  }
  syncAudioMuffle();
}

function closeAllHtmlModals() {
  for (const id of [...OPEN_MODALS]) {
    closeHtmlModal(id);
  }
}

// ==================== Rename & Instant Random Shop Name ====================

function rollRandomPlaqueName() {
  const curName = game ? game.getTelemetry().shopName : '';
  let p = PLAQUE_PREFIXES[0];
  let s = PLAQUE_SUFFIXES[0];
  let name = formatPlaqueName(p, s);
  for (let i = 0; i < 16; i++) {
    p = PLAQUE_PREFIXES[Math.floor(Math.random() * PLAQUE_PREFIXES.length)];
    s = PLAQUE_SUFFIXES[Math.floor(Math.random() * PLAQUE_SUFFIXES.length)];
    name = formatPlaqueName(p, s);
    if (name !== curName) break;
  }
  return { prefix: p, suffix: s, name };
}

function applyRandomShopNameDirectly() {
  if (!game) return '';
  audio.unlock();

  let newName = '';
  if (typeof game.randomizeShopName === 'function') {
    const res = game.randomizeShopName();
    newName = (res && res.detail && res.detail.displayShopName) || game.getTelemetry().shopName;
  } else {
    const rolled = rollRandomPlaqueName();
    game.state.plaquePrefix = rolled.prefix;
    game.state.plaqueSuffix = rolled.suffix;
    game.setCustomShopName('');
    newName = game.getTelemetry().shopName || rolled.name;
  }

  // 若改店名弹窗正开着，也同步填进输入框方便继续微调
  if (!els.modalText.hidden && activeTextModalCtx && activeTextModalCtx.kind === 'shop_and_chef') {
    els.textInputPrimary.value = newName;
    flashElement(els.textInputPrimary);
  }

  persistActiveSlot();
  renderFrame();
  syncDashboardUI(true);
  refreshSlotMiniList(true);
  flashElement(els.signboardPlaque);
  flashElement(els.mBtnRename);
  showToast(`已换店名：${newName}`, 2800);
  return newName;
}

function openShopRenameModal() {
  if (!game) return;
  const t = game.getTelemetry();
  activeTextModalCtx = { kind: 'shop_and_chef' };
  els.textModalTitle.textContent = '修改店名与掌柜名';
  els.textModalDesc.textContent = '自由输入你喜欢的名字；店名留空会自动使用经典招牌。';
  els.textInputLabel1.textContent = '排档店名（最多 12 字）';
  els.textInputPrimary.maxLength = 12;
  els.textInputPrimary.placeholder = '例如：阿强深夜烤串（留空用默认招牌）';
  els.textInputPrimary.value = t.customShopName || '';
  els.btnModalDice.hidden = false;
  els.textFieldSecondary.hidden = false;
  els.textInputLabel2.textContent = '掌柜名字（最多 10 字）';
  els.textInputSecondary.maxLength = 10;
  els.textInputSecondary.placeholder = '例如：海港大厨';
  els.textInputSecondary.value = t.chefName || '';
  els.btnTextClear.hidden = false;
  els.textModalError.hidden = true;
  openHtmlModal('modal-text-input');
  setTimeout(() => els.textInputPrimary.focus(), 30);
}

function openEngineTextInputModal(payload) {
  if (!game) return;
  const target = payload.target || 'shop_name';
  if (target === 'shop_name' || target === 'custom_shop_name') {
    openShopRenameModal();
    return;
  }
  if (target === 'chef_name') {
    openShopRenameModal();
    setTimeout(() => els.textInputSecondary.focus(), 40);
    return;
  }
  const maxLen = Math.max(4, Math.min(16, Number(payload.maxLength || payload.maxLen) || 8));
  activeTextModalCtx = {
    kind: 'custom_dish',
    dishId: payload.dishId,
    maxLen,
  };
  els.textModalTitle.textContent = payload.title || '给自创私房菜起名';
  els.textModalDesc.textContent = '给你研发的独家私房菜取个响亮的名字，会显示在菜单和排档纪念图里。';
  els.textInputLabel1.textContent = `私房菜名（最多 ${maxLen} 字）`;
  els.textInputPrimary.maxLength = maxLen;
  els.textInputPrimary.placeholder = payload.placeholder || `输入菜名（最多 ${maxLen} 字）`;
  els.textInputPrimary.value = payload.currentValue || '';
  els.btnModalDice.hidden = true;
  els.textFieldSecondary.hidden = true;
  els.btnTextClear.hidden = true;
  els.textModalError.hidden = true;
  openHtmlModal('modal-text-input');
  setTimeout(() => {
    els.textInputPrimary.focus();
    els.textInputPrimary.select();
  }, 30);
}

function confirmTextInputModal() {
  if (!game || !activeTextModalCtx) return;
  audio.unlock();
  const primary = els.textInputPrimary.value.trim();

  if (activeTextModalCtx.kind === 'custom_dish') {
    if (!primary) {
      els.textModalError.textContent = '请输入至少 1 个字的菜名';
      els.textModalError.hidden = false;
      return;
    }
    game.setCustomDishName(activeTextModalCtx.dishId, primary);
    persistActiveSlot();
    closeHtmlModal('modal-text-input');
    renderFrame();
    syncDashboardUI(true);
    showToast(`私房菜已改名：${primary}`);
    return;
  }

  const secondary = els.textInputSecondary.value.trim();
  game.setCustomShopName(primary);
  if (secondary) {
    game.setChefName(secondary);
  }
  persistActiveSlot();
  closeHtmlModal('modal-text-input');
  renderFrame();
  syncDashboardUI(true);
  refreshSlotMiniList(true);
  flashElement(els.signboardPlaque);
  flashElement(els.mBtnRename);
  showToast(`已换店名：${game.getTelemetry().shopName}`);
}

// ==================== Save Manager & Cross-Device Backup ====================

function switchSlot(slotId) {
  const sid = Number(slotId);
  if (![1, 2, 3].includes(sid)) return;
  audio.unlock();

  const curSlot = storage.getActiveSlot();
  if (sid === curSlot) {
    showToast(`当前正在玩存档 ${sid}`);
    return;
  }

  persistActiveSlot();
  storage.setActiveSlot(sid);
  const nextSnap = storage.loadSlot(sid);
  initGameInstance(nextSnap, true);
  audio.play('bell');
  showToast(nextSnap ? `已切换到存档 ${sid}（${storage.getSlotMeta(sid).shopName}）` : `已切换到存档 ${sid}（重新开店）`);
  if (!els.modalSaves.hidden) {
    renderSavesModalSlots();
  }
}

function refreshSlotMiniList(force = false) {
  if (!els.uiSlotList) return;
  const activeSlot = storage.getActiveSlot();
  const slots = storage.listSlots();
  const sig = `${activeSlot}|` + slots.map((s) => `${s.slotId}:${s.empty}:${s.shopName}:${s.day}:${s.coins}`).join('|');
  if (!force && sig === lastSlotListSig) return;
  lastSlotListSig = sig;

  setTextIfChanged(els.uiSlotPill, `存档 ${activeSlot}`);
  els.uiSlotList.innerHTML = '';

  for (const meta of slots) {
    const isCurrent = meta.slotId === activeSlot;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `slot-mini${isCurrent ? ' is-current' : ''}`;
    btn.setAttribute('role', 'listitem');
    btn.dataset.slotSwitch = String(meta.slotId);

    const main = document.createElement('div');
    main.className = 'slot-mini-main';

    const nameEl = document.createElement('span');
    nameEl.className = 'slot-mini-name';
    nameEl.textContent = meta.empty
      ? `存档 ${meta.slotId} · 空存档`
      : `存档 ${meta.slotId} · ${meta.shopName}`;

    const metaEl = document.createElement('span');
    metaEl.className = 'slot-mini-meta';
    metaEl.textContent = meta.empty
      ? '点击这里开始一局新排档'
      : `第 ${meta.day} 天 · ${formatCoins(meta.coins)} · ★${meta.reputationStars}`;

    main.appendChild(nameEl);
    main.appendChild(metaEl);

    const tag = document.createElement('span');
    tag.className = 'slot-mini-tag';
    tag.textContent = isCurrent ? '当前' : meta.empty ? '新开' : '切换';

    btn.appendChild(main);
    btn.appendChild(tag);
    btn.addEventListener('click', () => switchSlot(meta.slotId));
    els.uiSlotList.appendChild(btn);
  }
}

function setSaveCodeMsg(text, isOk) {
  if (!els.saveCodeMsg) return;
  els.saveCodeMsg.textContent = text;
  els.saveCodeMsg.className = `transfer-msg ${isOk ? 'is-ok' : 'is-err'}`;
  els.saveCodeMsg.hidden = false;
}

function downloadSaveBackupFile(slotId) {
  if (slotId === storage.getActiveSlot()) {
    persistActiveSlot();
  }
  const backupText = storage.exportSaveFileJson(slotId);
  if (!backupText) {
    setSaveCodeMsg(`存档 ${slotId} 是空的，还没有可保存的进度`, false);
    return;
  }
  const blob = new Blob([backupText], { type: 'text/plain;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `深夜像素排档-存档${slotId}-备份-${getTodayDateKey()}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
  setSaveCodeMsg(`已把存档 ${slotId} 保存到本地文件`, true);
}

function renderSavesModalSlots() {
  if (!els.savesModalSlots) return;
  const activeSlot = storage.getActiveSlot();
  const slots = storage.listSlots();
  els.savesModalSlots.innerHTML = '';

  for (const meta of slots) {
    const isCurrent = meta.slotId === activeSlot;
    const dist = DISTRICT_MAP[meta.currentDistrict] || DISTRICTS[0];
    const card = document.createElement('div');
    card.className = `save-slot-card${isCurrent ? ' is-active' : ''}`;

    const top = document.createElement('div');
    top.className = 'save-slot-top';
    const title = document.createElement('span');
    title.className = 'save-slot-title';
    title.textContent = meta.empty ? `存档 ${meta.slotId}（空存档）` : `存档 ${meta.slotId} · ${meta.shopName}`;
    const badge = document.createElement('span');
    badge.className = `badge ${isCurrent ? 'badge-amber' : meta.empty ? 'badge-muted' : 'badge-mint'}`;
    badge.textContent = isCurrent ? '正在游玩' : meta.empty ? '空档' : `第 ${meta.day} 天`;
    top.appendChild(title);
    top.appendChild(badge);

    const info = document.createElement('div');
    info.className = 'save-slot-info';
    info.textContent = meta.empty
      ? '还没有保存记录，可以切到这里开一家新店，或者把旧进度恢复到这里。'
      : `掌柜：${meta.chefName} · ${formatCoins(meta.coins)} · 口碑 ★${meta.reputationStars} · ${dist.name} · ${formatTimeShort(meta.updatedAt)}`;

    const actions = document.createElement('div');
    actions.className = 'save-slot-actions';

    const btnSwitch = document.createElement('button');
    btnSwitch.type = 'button';
    btnSwitch.className = `px-btn ${isCurrent ? 'px-btn-wood' : 'px-btn-gold'}`;
    btnSwitch.textContent = isCurrent ? '正在游玩' : meta.empty ? '切到这里开新店' : '切换游玩';
    btnSwitch.disabled = isCurrent;
    btnSwitch.addEventListener('click', () => {
      switchSlot(meta.slotId);
      closeHtmlModal('modal-saves');
    });

    const btnExport = document.createElement('button');
    btnExport.type = 'button';
    btnExport.className = 'px-btn px-btn-cyan';
    btnExport.dataset.exportSlot = String(meta.slotId);
    btnExport.textContent = '生成存档码';
    btnExport.disabled = Boolean(meta.empty && !isCurrent);
    btnExport.addEventListener('click', () => {
      if (meta.slotId === storage.getActiveSlot()) {
        persistActiveSlot();
      }
      const code = storage.exportSaveCode(meta.slotId);
      if (!code) {
        setSaveCodeMsg(`存档 ${meta.slotId} 是空的，无法生成存档码`, false);
        return;
      }
      els.saveCodeBox.value = code;
      els.saveCodeBox.focus();
      els.saveCodeBox.select();
      setSaveCodeMsg(`已生成存档 ${meta.slotId} 的存档码，点下方「复制存档码」即可发给新手机或电脑`, true);
    });

    const btnFile = document.createElement('button');
    btnFile.type = 'button';
    btnFile.className = 'px-btn px-btn-wood';
    btnFile.dataset.backupSlot = String(meta.slotId);
    btnFile.textContent = '保存到本地文件';
    btnFile.disabled = Boolean(meta.empty && !isCurrent);
    btnFile.addEventListener('click', () => downloadSaveBackupFile(meta.slotId));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'px-btn px-btn-danger';
    btnDel.dataset.deleteSlot = String(meta.slotId);
    btnDel.textContent = deleteConfirmSlot === meta.slotId ? '再点确认清空' : '清空存档';
    btnDel.disabled = Boolean(meta.empty);
    btnDel.addEventListener('click', () => {
      if (deleteConfirmSlot !== meta.slotId) {
        deleteConfirmSlot = meta.slotId;
        if (deleteConfirmTimer) clearTimeout(deleteConfirmTimer);
        deleteConfirmTimer = setTimeout(() => {
          deleteConfirmSlot = null;
          if (!els.modalSaves.hidden) renderSavesModalSlots();
        }, 4000);
        renderSavesModalSlots();
        return;
      }
      deleteConfirmSlot = null;
      storage.deleteSlot(meta.slotId);
      if (meta.slotId === storage.getActiveSlot()) {
        initGameInstance(null, true);
      }
      refreshSlotMiniList(true);
      renderSavesModalSlots();
      setSaveCodeMsg(`已清空存档 ${meta.slotId}`, true);
    });

    actions.appendChild(btnSwitch);
    actions.appendChild(btnExport);
    actions.appendChild(btnFile);
    actions.appendChild(btnDel);

    card.appendChild(top);
    card.appendChild(info);
    card.appendChild(actions);
    els.savesModalSlots.appendChild(card);
  }
}

function openSavesModal() {
  persistActiveSlot();
  els.importTargetSlot.value = String(storage.getActiveSlot());
  els.saveCodeMsg.hidden = true;
  deleteConfirmSlot = null;
  renderSavesModalSlots();
  openHtmlModal('modal-saves');
}

function applyImportedBackupText(rawText, targetSlot) {
  const res = storage.importAny(rawText, targetSlot);
  if (!res.ok) {
    setSaveCodeMsg(`恢复失败：${res.error || '内容不完整或格式不对'}`, false);
    audio.play('warn');
    return false;
  }
  storage.setActiveSlot(targetSlot);
  initGameInstance(res.snapshot, true);
  renderSavesModalSlots();
  refreshSlotMiniList(true);
  audio.play('perfect');
  setSaveCodeMsg(`恢复成功！已载入存档 ${targetSlot}：${res.summary.shopName}（第 ${res.summary.day} 天）`, true);
  showToast(`已恢复存档：${res.summary.shopName}`);
  return true;
}

// ==================== Audio & Preferences UI Sync ====================

function syncAudioControlsUI() {
  const vols = audio.getVolumes();
  const muted = audio.isMuted();

  const pairs = [
    [els.volMaster, els.volMasterVal, els.mVolMaster, els.mVolMasterVal, vols.master],
    [els.volBgm, els.volBgmVal, els.mVolBgm, els.mVolBgmVal, vols.bgm],
    [els.volSfx, els.volSfxVal, els.mVolSfx, els.mVolSfxVal, vols.sfx],
    [els.volAmbient, els.volAmbientVal, els.mVolAmbient, els.mVolAmbientVal, vols.ambient],
  ];

  for (const [dIn, dVal, mIn, mVal, v] of pairs) {
    const pct = Math.round(v * 100);
    if (dIn && Number(dIn.value) !== pct) dIn.value = String(pct);
    if (mIn && Number(mIn.value) !== pct) mIn.value = String(pct);
    setTextIfChanged(dVal, `${pct}%`);
    setTextIfChanged(mVal, `${pct}%`);
  }

  setTextIfChanged(els.marqueeMuteLabel, muted ? '已静音' : '有声');
  if (els.btnMuteMixer) {
    els.btnMuteMixer.textContent = muted ? '静音:开' : '静音:关';
    els.btnMuteMixer.className = `mini-toggle ${muted ? 'is-warn' : 'is-on'}`;
  }
  if (els.mBtnMute) {
    els.mBtnMute.textContent = muted ? '静音:开' : '静音:关';
    els.mBtnMute.className = `mini-toggle ${muted ? 'is-warn' : 'is-on'}`;
  }
  if (game && game.state) {
    game.state.muted = muted;
  }
}

function syncLowPowerUI() {
  const lp = Boolean(game && game.state && game.state.lowPowerMode);
  if (els.btnLowPower) {
    els.btnLowPower.textContent = lp ? '省电模式' : '流畅画质';
    els.btnLowPower.className = `mini-toggle ${lp ? 'is-on' : ''}`;
  }
  if (els.mHubLowPower) {
    els.mHubLowPower.textContent = lp ? '画质：省电' : '画质：流畅';
  }
}

function setLowPowerMode(enabled) {
  if (!game || !game.state) return;
  const val = Boolean(enabled);
  game.state.lowPowerMode = val;
  if (game.state.settings) game.state.settings.lowPowerMode = val;
  persistActiveSlot();
  syncLowPowerUI();
  showToast(val ? '已切换到省电模式' : '已切换到流畅画质');
}

function setFocusMode(enabled) {
  const on = Boolean(enabled);
  document.body.classList.toggle('focus-mode', on);
  if (els.btnExitFocus) els.btnExitFocus.hidden = !on;
  if (els.btnToggleFocus) {
    const label = els.btnToggleFocus.querySelector('span');
    if (label) label.textContent = on ? '退出全屏' : '全屏游玩';
  }
  storage.savePreferences({ focusMode: on });
  requestAnimationFrame(() => {
    applyCanvasSize();
    renderFrame();
  });
}

// ==================== Dashboard Live Telemetry Sync ====================

function syncDashboardUI(force = false) {
  if (!game) return;
  const t = game.getTelemetry();
  const tierIdx = Math.max(0, Math.min(SHOP_TIERS.length - 1, Number(game.state.shopTier || 0)));
  const tierCfg = SHOP_TIERS[tierIdx] || SHOP_TIERS[0];
  const todayKey = getTodayDateKey();
  const todayBestRec = (game.state.dailyBestHistory && game.state.dailyBestHistory[todayKey]) || t.dailyBest;
  const todayBestScore = todayBestRec && typeof todayBestRec.score === 'number' ? todayBestRec.score : 0;

  // Signboard & Topbar
  setTextIfChanged(els.uiShopName, t.shopName);
  setTextIfChanged(els.mShopName, t.shopName);
  setTextIfChanged(els.uiChefName, t.chefName);
  setTextIfChanged(els.uiShopTier, tierCfg ? tierCfg.name : '街边小排档');
  setTextIfChanged(els.uiStatDay, t.isDailyChallenge ? '每日挑战' : `第 ${t.day} 天`);
  setTextIfChanged(els.uiStatCoins, formatCoins(t.isDailyChallenge ? t.dayCoins : t.coins));
  setTextIfChanged(els.uiStatStars, `★${t.reputationStars}`);

  // Marquee & Live Status
  const clockDisplay = `${t.clockStr} ${t.nightStageName}`;
  setTextIfChanged(els.marqueeStatus, `${t.districtName} · ${clockDisplay}`);
  setTextIfChanged(els.uiDistrictName, t.districtName);
  setTextIfChanged(els.uiNightClock, clockDisplay);
  setTextIfChanged(els.uiWeatherPill, t.weatherName || '夜色微风');

  setTextIfChanged(els.mHubDistrict, t.districtName);
  setTextIfChanged(
    els.mHubStatus,
    `${clockDisplay} · ${t.weatherName || '夜色'} · 每日挑战最高 ${formatCoins(todayBestScore)}`,
  );

  // Today's bonus / Food Exam banner
  let buffText = '今日加成：午夜进货待开箱';
  let buffTitle = buffText;
  if (t.activeBoss) {
    buffText = `美食大考：${t.activeBoss.name}`;
    buffTitle = t.activeBoss.subtitle
      ? `美食大考：${t.activeBoss.name} · ${t.activeBoss.subtitle}`
      : buffText;
  } else if (t.sourcingBuff) {
    buffText = `鲜货加成：${t.sourcingBuff.name} · ${t.sourcingBuff.shortDesc}`;
    buffTitle = buffText;
  } else if (t.nightEvent) {
    buffText = `夜宵主题：${t.nightEvent.name}`;
    buffTitle = buffText;
  }
  setTextIfChanged(els.uiBuffText, buffText);
  if (els.uiBuffBanner && els.uiBuffBanner.title !== buffTitle) {
    els.uiBuffBanner.title = buffTitle;
  }

  // Mode Switcher state
  if (t.isDailyChallenge) {
    setTextIfChanged(els.uiModeBadge, '每日挑战中');
    els.uiModeBadge.className = 'badge badge-cyan';
    els.btnModeStory.classList.remove('is-active');
    els.btnModeDaily.classList.add('is-active');
    setTextIfChanged(els.mBtnDaily, '回剧情');
    setTextIfChanged(els.mHubDaily, '返回剧情营业');
  } else {
    setTextIfChanged(els.uiModeBadge, t.day > 12 ? '无尽营业中' : '剧情创业中');
    els.uiModeBadge.className = 'badge badge-mint';
    els.btnModeStory.classList.add('is-active');
    els.btnModeDaily.classList.remove('is-active');
    setTextIfChanged(els.mBtnDaily, '挑战');
    setTextIfChanged(els.mHubDaily, '每日挑战');
  }
  setTextIfChanged(els.uiDailyDate, todayKey.slice(5));
  setTextIfChanged(
    els.uiDailySub,
    `全员同局 90 秒 · 今日最高 ${formatCoins(todayBestScore)}${todayBestRec && todayBestRec.rank ? ` (${todayBestRec.rank}级)` : ''}`,
  );

  // Combo & Fever badge
  if (t.feverActive) {
    setTextIfChanged(els.uiComboPill, `满堂红！×${t.combo}`);
    els.uiComboPill.className = 'badge badge-amber';
  } else if (t.combo >= 3) {
    setTextIfChanged(els.uiComboPill, `连击 ×${t.combo}`);
    els.uiComboPill.className = 'badge badge-mint';
  } else {
    setTextIfChanged(els.uiComboPill, `连击 ×${t.combo}`);
    els.uiComboPill.className = 'badge badge-muted';
  }

  // Daily Goal & Progress Metrics
  if (t.dailyGoal) {
    const prog = Math.max(0, Number(t.dailyGoal.progress) || 0);
    const target = Math.max(1, Number(t.dailyGoal.target) || 1);
    const pct = Math.min(100, Math.round((prog / target) * 100));
    const statusSuffix = t.dailyGoal.completed ? '（已完成）' : t.dailyGoal.failed ? '（未达成）' : '';
    setTextIfChanged(els.uiQuestTitle, `${t.dailyGoal.title}${statusSuffix}`);
    setTextIfChanged(els.uiQuestRatio, `${Math.min(prog, target)}/${target}`);
    if (els.uiQuestBar) els.uiQuestBar.style.width = `${pct}%`;
  } else {
    setTextIfChanged(els.uiQuestTitle, '今日任务：热火朝天营业中');
    setTextIfChanged(els.uiQuestRatio, '—');
    if (els.uiQuestBar) els.uiQuestBar.style.width = '0%';
  }

  setTextIfChanged(els.uiAchCount, `${t.achCompleted}/${t.achTotal}`);
  setTextIfChanged(els.uiDexCount, `${t.seenCustomers}/${t.totalCustomers}`);
  setTextIfChanged(els.uiLabCount, `${t.customDishesCount}/6`);

  if (els.chkKeyHints && els.chkKeyHints.checked !== t.showKeyHints) {
    els.chkKeyHints.checked = t.showKeyHints;
  }

  syncLowPowerUI();

  // Recent highlight log
  const logs = Array.isArray(t.recentLogs) ? t.recentLogs.slice(0, 6) : [];
  const logSig = logs.join('\n');
  if (force || logSig !== lastRenderedLogSig) {
    lastRenderedLogSig = logSig;
    if (els.uiTelegraphLog) {
      els.uiTelegraphLog.innerHTML = '';
      const displayLogs = logs.length > 0 ? logs : [`[${t.clockStr}] 炭火已就绪，点击画面开始深夜营业！`];
      for (const raw of displayLogs) {
        const li = document.createElement('li');
        li.className = 'log-item';
        const match = /^\[(\d{2}:\d{2})\]\s*(.*)$/.exec(String(raw));
        if (match) {
          const ts = document.createElement('span');
          ts.className = 'log-time';
          ts.textContent = match[1];
          const msg = document.createElement('span');
          msg.textContent = match[2];
          li.appendChild(ts);
          li.appendChild(msg);
        } else {
          li.textContent = String(raw);
        }
        els.uiTelegraphLog.appendChild(li);
      }
    }
  }
}

// ==================== Main Loop ====================

function scheduleFrame() {
  if (paused || frameId !== null) return;
  lastFrameMs = performance.now();
  frameId = requestAnimationFrame(loop);
}

function loop(now) {
  frameId = null;
  if (paused) return;

  const isLowPower = Boolean(game && game.state && game.state.lowPowerMode);
  if (isLowPower && now - lastRenderMs < 32) {
    frameId = requestAnimationFrame(loop);
    return;
  }

  const dtSec = Math.min(0.05, Math.max(0, (now - lastFrameMs) / 1000));
  lastFrameMs = now;
  lastRenderMs = now;

  if (game) {
    game.update(dtSec * 1000);
    renderFrame();
    if (now - lastUiSyncMs >= UI_SYNC_INTERVAL_MS) {
      lastUiSyncMs = now;
      syncDashboardUI(false);
    }
  }

  frameId = requestAnimationFrame(loop);
}

// ==================== Pointer & Keyboard Input Wiring ====================

let activePointerId = null;

els.canvas.addEventListener('pointerdown', (e) => {
  if (paused || !game) return;
  e.preventDefault();
  audio.unlock();
  const pt = pointerToDesign(e);
  if (!pt) return;
  activePointerId = e.pointerId;
  try {
    els.canvas.setPointerCapture(e.pointerId);
  } catch (_) {}
  game.onPointer('pointerdown', pt.x, pt.y, e.pointerId);
  renderFrame();
  syncDashboardUI(false);
});

els.canvas.addEventListener('pointermove', (e) => {
  if (paused || !game) return;
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  const pt = pointerToDesign(e);
  if (!pt) return;
  if (activePointerId !== null || (game.state && game.state.gesture && game.state.gesture.pointerDown)) {
    e.preventDefault();
    game.onPointer('pointermove', pt.x, pt.y, e.pointerId);
    renderFrame();
  }
});

function finishPointer(type, e) {
  if (paused || !game) return;
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  activePointerId = null;
  try {
    if (els.canvas.hasPointerCapture(e.pointerId)) {
      els.canvas.releasePointerCapture(e.pointerId);
    }
  } catch (_) {}
  const pt = pointerToDesign(e) || { x: 0, y: 0 };
  game.onPointer(type, pt.x, pt.y, e.pointerId);
  renderFrame();
  syncDashboardUI(false);
}

els.canvas.addEventListener('pointerup', (e) => finishPointer('pointerup', e));
els.canvas.addEventListener('pointercancel', (e) => finishPointer('pointercancel', e));
els.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement ? document.activeElement.tagName : '';
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (isHtmlModalOpen()) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeAllHtmlModals();
    } else if (e.key === 'Enter' && !els.modalText.hidden && document.activeElement !== els.btnModalDice) {
      e.preventDefault();
      confirmTextInputModal();
    }
    return;
  }

  if (typing || paused || !game) return;

  audio.unlock();
  const res = game.handleKeyDown(e.key);
  if (res && res.handled) {
    e.preventDefault();
    renderFrame();
    syncDashboardUI(true);
  }
});

// ==================== UI Button & Control Bindings ====================

function bindVolumeSlider(inputEl, channel) {
  if (!inputEl) return;
  inputEl.addEventListener('input', () => {
    audio.unlock();
    const val = Math.max(0, Math.min(1, Number(inputEl.value) / 100));
    audio.setVolume(channel, val);
    syncAudioControlsUI();
  });
}

bindVolumeSlider(els.volMaster, 'master');
bindVolumeSlider(els.volBgm, 'bgm');
bindVolumeSlider(els.volSfx, 'sfx');
bindVolumeSlider(els.volAmbient, 'ambient');
bindVolumeSlider(els.mVolMaster, 'master');
bindVolumeSlider(els.mVolBgm, 'bgm');
bindVolumeSlider(els.mVolSfx, 'sfx');
bindVolumeSlider(els.mVolAmbient, 'ambient');

function toggleMuteAll() {
  audio.unlock();
  audio.toggleMuted();
  syncAudioControlsUI();
}

els.btnQuickMute?.addEventListener('click', toggleMuteAll);
els.btnMuteMixer?.addEventListener('click', toggleMuteAll);
els.mBtnMute?.addEventListener('click', toggleMuteAll);

els.btnToggleFocus?.addEventListener('click', () => {
  setFocusMode(!document.body.classList.contains('focus-mode'));
});
els.btnExitFocus?.addEventListener('click', () => setFocusMode(false));

els.btnOpenRename?.addEventListener('click', openShopRenameModal);
els.mBtnRename?.addEventListener('click', openShopRenameModal);
els.mHubRename?.addEventListener('click', () => {
  closeHtmlModal('modal-mobile-hub');
  openShopRenameModal();
});

els.btnDicePlaque?.addEventListener('click', applyRandomShopNameDirectly);
els.mHubDice?.addEventListener('click', () => {
  applyRandomShopNameDirectly();
  closeHtmlModal('modal-mobile-hub');
});

els.btnModalDice?.addEventListener('click', () => {
  const rolled = rollRandomPlaqueName();
  els.textInputPrimary.value = rolled.name;
  flashElement(els.textInputPrimary);
  els.textInputPrimary.focus();
});

els.btnTextClear?.addEventListener('click', () => {
  els.textInputPrimary.value = '';
  els.textInputPrimary.focus();
});

els.btnTextConfirm?.addEventListener('click', confirmTextInputModal);

// Mode Switchers
function switchToStoryMode() {
  if (!game) return;
  audio.unlock();
  if (game.state.isDailyChallenge) {
    game.exitDailyChallenge();
    renderFrame();
    syncDashboardUI(true);
  } else {
    showToast('当前正在剧情创业模式');
  }
}

function toggleDailyChallengeMode() {
  if (!game) return;
  audio.unlock();
  if (game.state.isDailyChallenge) {
    game.exitDailyChallenge();
  } else {
    persistActiveSlot();
    game.startDailyChallenge(getTodayDateKey());
  }
  renderFrame();
  syncDashboardUI(true);
}

els.btnModeStory?.addEventListener('click', switchToStoryMode);
els.btnModeDaily?.addEventListener('click', () => {
  if (!game) return;
  audio.unlock();
  if (!game.state.isDailyChallenge) {
    persistActiveSlot();
    game.startDailyChallenge(getTodayDateKey());
    renderFrame();
    syncDashboardUI(true);
  } else {
    showToast('已在每日挑战中！');
  }
});
els.mBtnDaily?.addEventListener('click', toggleDailyChallengeMode);
els.mHubDaily?.addEventListener('click', () => {
  closeHtmlModal('modal-mobile-hub');
  toggleDailyChallengeMode();
});

// Poster Controls
els.btnModePoster?.addEventListener('click', openPosterModal);
els.mBtnPoster?.addEventListener('click', openPosterModal);
els.mHubPoster?.addEventListener('click', () => {
  closeHtmlModal('modal-mobile-hub');
  openPosterModal();
});
els.btnDownloadPoster?.addEventListener('click', () => downloadHighResPoster());
els.btnPosterRefresh?.addEventListener('click', () => {
  renderPosterToCanvas(els.posterPreviewCanvas);
  showToast('已刷新排档纪念图');
});
els.btnPosterSave?.addEventListener('click', () => downloadHighResPoster());

// Saves Modal & Backup Transfer
els.btnOpenSaves?.addEventListener('click', openSavesModal);
els.mBtnSaves?.addEventListener('click', openSavesModal);
els.mHubSaves?.addEventListener('click', () => {
  closeHtmlModal('modal-mobile-hub');
  openSavesModal();
});

els.btnCopyCode?.addEventListener('click', async () => {
  const code = els.saveCodeBox.value.trim();
  if (!code) {
    setSaveCodeMsg('请先点上方「生成存档码」', false);
    return;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(code);
    } else {
      els.saveCodeBox.select();
      document.execCommand('copy');
    }
    setSaveCodeMsg('存档码已复制！发给新手机或电脑后粘贴进来就能恢复进度', true);
  } catch (_) {
    els.saveCodeBox.select();
    setSaveCodeMsg('已全选存档码，请手动复制保存', true);
  }
});

els.btnImportCode?.addEventListener('click', () => {
  const raw = els.saveCodeBox.value.trim();
  const targetSlot = Number(els.importTargetSlot.value || storage.getActiveSlot());
  if (!raw) {
    setSaveCodeMsg('请先在上方输入框粘贴存档码', false);
    return;
  }
  applyImportedBackupText(raw, targetSlot);
});

els.btnImportFile?.addEventListener('click', () => {
  if (!els.fileImportSave) return;
  els.fileImportSave.value = '';
  els.fileImportSave.click();
});

els.fileImportSave?.addEventListener('change', () => {
  const file = els.fileImportSave.files && els.fileImportSave.files[0];
  if (!file) return;
  const targetSlot = Number(els.importTargetSlot.value || storage.getActiveSlot());
  const reader = new FileReader();
  reader.onload = () => {
    const text = typeof reader.result === 'string' ? reader.result : '';
    applyImportedBackupText(text, targetSlot);
  };
  reader.onerror = () => {
    setSaveCodeMsg('读取本地文件失败，请重新选择备份文件', false);
  };
  reader.readAsText(file, 'utf-8');
});

// Mobile Settings Modal
els.mBtnHub?.addEventListener('click', () => {
  syncAudioControlsUI();
  syncDashboardUI(true);
  openHtmlModal('modal-mobile-hub');
});

els.btnLowPower?.addEventListener('click', () => {
  setLowPowerMode(!(game && game.state && game.state.lowPowerMode));
});
els.mHubLowPower?.addEventListener('click', () => {
  setLowPowerMode(!(game && game.state && game.state.lowPowerMode));
});

els.chkKeyHints?.addEventListener('change', () => {
  if (!game) return;
  const val = Boolean(els.chkKeyHints.checked);
  game.setShowKeyHints(val);
  storage.savePreferences({ showKeyHints: val });
  renderFrame();
});

// Close buttons & backdrop click
document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => closeHtmlModal(btn.dataset.closeModal));
});
document.querySelectorAll('.px-modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeHtmlModal(backdrop.id);
  });
});

// ==================== Resize, Visibility & Unload ====================

if (typeof ResizeObserver === 'function') {
  const ro = new ResizeObserver(() => {
    applyCanvasSize();
    if (!paused) renderFrame();
  });
  ro.observe(els.stageViewport);
}

window.addEventListener('resize', () => {
  applyCanvasSize();
  if (game && typeof game.setShowKeyHints === 'function') {
    const isMobileViewport = window.innerWidth <= 960;
    if (isMobileViewport && game.state && game.state.settings && game.state.settings.showKeyHints) {
      game.setShowKeyHints(false);
    }
  }
  if (!paused) renderFrame();
});

document.addEventListener('visibilitychange', () => {
  paused = Boolean(document.hidden);
  audio.setPaused(paused);
  if (paused) {
    persistActiveSlot();
    if (frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    return;
  }
  applyCanvasSize();
  renderFrame();
  scheduleFrame();
});

window.addEventListener('pagehide', () => persistActiveSlot());
window.addEventListener('beforeunload', () => persistActiveSlot());

// ==================== Offline Service Worker ====================

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}

// ==================== Bootstrap ====================

if (initialPrefs.focusMode && window.innerWidth > 960) {
  document.body.classList.add('focus-mode');
  if (els.btnExitFocus) els.btnExitFocus.hidden = false;
  if (els.btnToggleFocus) {
    const label = els.btnToggleFocus.querySelector('span');
    if (label) label.textContent = '退出全屏';
  }
}

syncAudioControlsUI();
preloadAtlas();
void loadGameFont();

const initialSnap = storage.loadActiveProgress();
initGameInstance(initialSnap, false);
scheduleFrame();
registerServiceWorker();

storage.hydrateFromIndexedDB().then((res) => {
  if (!res || !res.ok) return;
  const activeSlot = storage.getActiveSlot();
  if (res.restoredSlots && res.restoredSlots.includes(activeSlot) && !initialSnap) {
    const restored = storage.loadSlot(activeSlot);
    if (restored) {
      initGameInstance(restored, true);
      showToast('已自动恢复本地备份进度');
    }
  }
  refreshSlotMiniList(true);
}).catch(() => {});

window.__MPS_DEFINITIVE__ = {
  version: APP_VERSION,
  get game() {
    return game;
  },
  storage,
  audio,
  assets,
  getTelemetry: () => (game ? game.getTelemetry() : null),
  switchSlot,
  applyRandomShopNameDirectly,
  openShopRenameModal,
  openSavesModal,
  openPosterModal,
  downloadHighResPoster,
  renderPosterToCanvas,
  setFocusMode,
  setLowPowerMode,
  syncDashboardUI,
};
