<div align="center">

# 🏮 Midnight Pixel Stall (v2.6)

**Zero-dependency, offline-ready pixel-art late-night street food simulation game built with pure Canvas 2D & ES Modules.**

[![Play Online](https://img.shields.io/badge/🎮_Play_Now-GitHub_Pages-ff8a30?style=for-the-badge)](https://like-study1.github.io/midnight-pixel-stall-en/)
[![Version](https://img.shields.io/badge/Version-v2.6-ffd659?style=for-the-badge)](#)
[![Engine](https://img.shields.io/badge/Engine-Canvas_2D_%2F_Pure_ESM-5ee39a?style=for-the-badge)](#)
[![License](https://img.shields.io/badge/License-MIT-6cd9ff?style=for-the-badge)](./LICENSE)

<p>
  <a href="https://like-study1.github.io/midnight-pixel-stall-en/">
    <img src="./cover.png" alt="Midnight Pixel Stall Cover" width="300" />
  </a>
</p>

**[👉 Play Directly in Your Browser (Mobile Portrait & Desktop)](https://like-study1.github.io/midnight-pixel-stall-en/)**

*(Looking for the Chinese repository? See [midnight-pixel-stall](https://github.com/like-study1/midnight-pixel-stall). Note: in-game UI is in Simplified Chinese.)*

</div>

---

## ✨ Key Features

- **4 Cuisines & 12 Signature Night-Market Dishes**
  - **BBQ**: Charcoal Skewers, Honey Glazed Wings, Garlic Grilled Oysters
  - **Staples**: House Street Wrap, Teppan Fried Rice, Crispy Potstickers
  - **Noodles**: Midnight Ramen, Hot & Sour Noodles, Signature Seafood Hotpot
  - **Seafood**: Sizzling Eel Rice, Spicy Crawfish, Charcoal-Grilled Lobster
- **3 Drinks with Precision Pouring**: Hot Green Tea, Chilled Draft Beer, and Iced Water. Hit the golden target zone for a **Perfect Pour** (`1.35×` earnings bonus + double Fever energy).
- **🔥 Fever Mode**: Charge 15 Fever energy to unleash 9 seconds of high-speed cooking (`1.4×` cook speed + bonus tips), followed by a 12-second cooldown. Letting an angry customer walk out resets your gauge.
- **👥 8 Unique Staff Members & 4 Stall Expansion Tiers**: Grow from a humble street-corner stand into a 4-seat, 4-stove, 4-staff midnight flagship stall with automatic staff assignment and quick shift swapping.
- **🌙 12 Themed Days + Endless Mode**: Nightly special events, daily side goals, a **30-Customer Dex**, and **10 Achievements**.
- **💾 100% Offline & Self-Contained**: Bundled with a 168-sprite pixel atlas, 12 pre-rendered 44.1 kHz MP3 audio tracks, a subsetted CJK font (1,248 glyphs), automatic `localStorage` saves, and PWA home-screen support.

---

## 🎮 How to Play

1. **Take Orders & Cook**: Tap drink dispensers or stove dishes at the bottom deck to match customer orders.
2. **Refill & Clean**: Tap ingredient stations whenever supplies run low, and clear dirty bowls quickly for extra tips.
3. **Upgrade Between Shifts**: Spend earned coins after closing time to expand your stall, unlock/upgrade dishes, hire and train staff, and chase 3-star shifts.

---

## 📁 Project Structure

```text
.
├── index.html                  # Portrait-responsive entry page (fonts, PWA & Open Graph metadata)
├── manifest.webmanifest        # PWA web app manifest
├── app.js                      # Standalone Canvas 2D launcher, letterbox scaling & auto-save
├── audio.js                    # Zero-dependency HTML5 <audio> pool (unlocks on first tap)
├── storage.js                  # localStorage v4 persistence wrapper
├── core/                       # Platform-agnostic pure ESM game core
│   ├── config.js               # Cuisines, dishes, staff, days, events, dex & achievements config
│   ├── engine.js               # Game state machine & simulation loop
│   ├── renderer.js             # Pixel-art Canvas 2D scene & UI renderer
│   ├── pixel-sprites.js        # Sprite drawing helpers
│   └── atlas-meta.js           # Sprite atlas coordinates metadata
├── assets/
│   ├── sprites/                # pixel-atlas.png (168 sprites), tavern-bg.png, app-icon.png
│   └── audio/                  # bgm.mp3 + 11 sound effects (44.1 kHz MP3)
├── fonts/
│   ├── NotoSansSC-Subset.ttf   # Subsetted font (1,248 glyphs)
│   └── OFL-NotoSansSC.txt      # SIL Open Font License 1.1
├── cover.png                   # 1080×1920 vertical cover poster
└── .github/workflows/
    └── deploy-pages.yml        # Automated GitHub Pages deployment workflow
```

---

## 🛠️ Run Locally

Because the game uses standard ES Modules (`<script type="module">`), serve it with any local static HTTP server rather than opening `index.html` over `file://`:

```bash
# Option 1: Node.js
npx serve .

# Option 2: Python
python -m http.server 8080
```

Then visit `http://localhost:8080` in your browser (portrait viewport recommended).

---

## 📄 License

- Code is released under the [MIT License](./LICENSE).
- The bundled font `fonts/NotoSansSC-Subset.ttf` is derived from Noto Sans SC and licensed under the [SIL Open Font License 1.1](./fonts/OFL-NotoSansSC.txt).
