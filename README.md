<div align="center">

# 🏮 Midnight Pixel Stall · Definitive Edition v4.0

**100% offline, zero-dependency pixel-art late-night street food simulation game built with pure Canvas 2D & ES Modules.**

[![Play Online](https://img.shields.io/badge/🎮_Play_Now-GitHub_Pages-ff8a30?style=for-the-badge)](https://like-study1.github.io/midnight-pixel-stall-en/)
[![Version](https://img.shields.io/badge/Version-v4.0_Definitive-ffd659?style=for-the-badge)](#)
[![Engine](https://img.shields.io/badge/Engine-Canvas_2D_%2F_Pure_ESM-5ee39a?style=for-the-badge)](#)
[![License](https://img.shields.io/badge/License-MIT-6cd9ff?style=for-the-badge)](./LICENSE)

<p>
  <a href="https://like-study1.github.io/midnight-pixel-stall-en/">
    <img src="./cover.png" alt="Midnight Pixel Stall Definitive Edition Cover" width="300" />
  </a>
</p>

**[👉 Play Directly in Your Browser (Mobile Portrait & Desktop)](https://like-study1.github.io/midnight-pixel-stall-en/)**

*(Looking for the Chinese repository? See [midnight-pixel-stall](https://github.com/like-study1/midnight-pixel-stall). Note: in-game UI and controls remain in Simplified Chinese.)*

</div>

---

## ✨ What's New in v4.0 Definitive Edition

- **📱 Responsive Mobile & Desktop Layouts**
  - **Mobile Portrait**: Full-screen pixel canvas with a compact top quick bar (rename, daily challenge, saves, keepsake poster, settings) and home-screen PWA offline support.
  - **Desktop Widescreen**: Centered pixel stall framed by twin side panels for signboard renaming & random names, mode switching, save management & transfer, live shift feed, audio & display settings, keyboard guide, keepsake poster export, and one-click fullscreen play.
- **🌃 4 Animated Night-Market Districts & Dynamic Lighting/Weather**: **Harbor Alley (fireflies) → Neon Street (rain) → Canal Lanterns (cherry blossoms) → Skyline Rooftop (shooting stars)**, with a 4-phase night cycle (dusk → starry night → deep midnight → dawn), `360×780` crisp pixel backgrounds, and **211 lossless RGBA sprites**.
- **✋ Full Gestures + Keyboard Controls**: Supports **drag-to-serve**, **hold-to-pour**, and **swipe-to-wipe**, while preserving easy single-tap play. Desktop adds keyboard shortcuts (`1–3` / `Q–Y` / `A–F` / `Z/X/C` / `Space` / `G` / `P`) with toggleable keycap hints.
- **🍢 5 Cuisines · 20 Dishes + 5 Upgradeable Drinks + Midnight Dish Lab**
  - Includes the **Oden & Night-Cuisine** lineup (multi-serving warm oden pot, tamago, tempura, sukiyaki) plus **4 bond-unlocked secret dishes**.
  - Adds **Osmanthus Plum Drink** and **Warm Sake** alongside Green Tea, Draft Beer, and Iced Water (all equippable & upgradeable).
  - **Dish Lab**: Combine `5 bases × 5 broths/sauces × 4 toppings = 100 combos`, name custom dishes freely, and let all 8 staff members cook and serve them.
- **🔥 Rich Shift Mechanics & Long-Term Progression**
  - **Optional Wok-Flip** toggle (hands-on flame boost or classic relaxed auto-cook), custom ingredient boosts, hot-order chains (`×1.5 → ×2.5`), player-triggered Fever Mode, queue samples & bell calls, and 4 surprise rush events.
  - **4 Story Culinary Exams & Fireworks Victory** (Days 3 / 6 / 9 / 12) + **Daily Challenge** (90-second shared run).
  - **Midnight Sourcing & Gold Stars**, **30-Customer 5-Heart Bonds & Diary Cards**, **Customizable Stall Decor & Signboards**, **Branch Staff Dividends**, and split **Pause / Settings / Notice** panels.
- **🎵 Dynamic Audio Mixer & 💾 Safe Multi-Save Backup**
  - Independent Master / BGM / SFX / Ambient volume sliders, pentatonic combo chimes, and procedural night ambience per district (with `<audio>` fallback).
  - **3 independent saves** with automatic dual-layer saving, transfer codes, local backup file export/import, and keepsake poster PNG download.

---

## 📁 Project Structure

```text
.
├── index.html                  # Responsive desktop/mobile entry page (English meta & OG tags)
├── styles.css                  # Widescreen side panels & portrait-adaptive styling
├── app.js                      # Launcher (gesture/keyboard bridge, saves, settings, posters)
├── audio.js                    # Web Audio mixer & district ambience (with fallback pool)
├── storage.js                  # 3-save auto-backup, transfer codes & local file export/import
├── manifest.webmanifest        # PWA web app manifest
├── sw.js                       # Offline service worker (network-first for code/pages)
├── core/                       # Platform-agnostic pure ESM game core
│   ├── config.js               # Balance, cuisines, staff, days & patch notes
│   ├── v3-data.js              # Sourcing, customer bonds, decor & branch districts
│   ├── v4-data.js              # 5 drinks, Dish Lab, story exams & daily challenge
│   ├── v4-fx.js                # Lighting stamps, sky cycle, weather, flying coins & fireworks
│   ├── engine.js               # Core state machine, gestures & keyboard input
│   ├── renderer.js             # Hi-bit Canvas 2D renderer & keepsake poster generator
│   ├── pixel-sprites.js        # Sprite drawing & composite dish helpers
│   └── atlas-meta.js           # 211-sprite atlas coordinates metadata
├── assets/
│   ├── icon-192.png / icon-512.png  # App & PWA icons
│   ├── cover.png               # 1080×1920 vertical cover poster
│   ├── sprites/                # 211-sprite lossless atlas + 4 district 360×780 backgrounds
│   └── audio/                  # bgm.mp3 + 11 sound effects (44.1 kHz MP3)
├── fonts/
│   ├── NotoSansSC-Definitive.ttf    # Subsetted CJK font (1,911 glyphs)
│   └── OFL-NotoSansSC.txt      # SIL Open Font License 1.1
├── cover.png                   # Repository showcase cover image
└── .github/workflows/
    └── deploy-pages.yml        # Automated GitHub Pages deployment workflow
```

---

## 🛠️ Run Locally

Because the game uses standard ES Modules (`<script type="module">`), serve it with any local static HTTP server rather than opening `index.html` over `file://`:

```bash
# Option 1: Node.js
npx serve . -l 4173

# Option 2: Python
python -m http.server 4173
```

Then visit `http://127.0.0.1:4173/` in your browser.

---

## 📄 License

- Code is released under the [MIT License](./LICENSE).
- The bundled font `fonts/NotoSansSC-Definitive.ttf` is derived from Noto Sans SC and licensed under the [SIL Open Font License 1.1](./fonts/OFL-NotoSansSC.txt).
