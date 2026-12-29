# Fruit Flick

HTML/CSS/JS cartoon fruit-flicking game project configured with Vite, cohesive SVG sprites, Web Audio sound effects, and a modular HTML5 Canvas engine.

## Project Structure

```text
├── index.html                    # Main HTML entry point & state overlays
├── package.json                  # Scripts and dependencies
├── vite.config.js                # Vite dev server and build config
├── assets/
│   ├── images/
│   │   ├── favicon.svg           # Matching cartoon app icon
│   │   ├── fruits/               # apple, orange, watermelon, banana, strawberry, grape
│   │   ├── basket/               # Layered basket-back.svg & basket-front.svg
│   │   └── backgrounds/          # Full-bleed orchard-bg.svg
│   ├── audio/                    # Optional custom audio overrides (see README)
│   └── fonts/                    # Custom web fonts
└── src/
    ├── main.js                   # App bootstrap, HUD, and overlay wiring
    ├── styles/
    │   └── main.css              # Sunny cartoon responsive UI styling
    ├── game/
    │   ├── engine.js             # requestAnimationFrame loop (fixed dt + clamping)
    │   ├── viewport.js           # Responsive canvas, DPR, and virtual-space scaling
    │   ├── renderer.js           # Layered cartoon sprite & FX renderer
    │   ├── assets.js             # Reusable sprite manifest, loader & drawSprite()
    │   ├── audio.js              # Procedural cartoon SFX & custom audio loader
    │   ├── state.js              # Game state machine & persistent best score
    │   ├── physics.js            # Gravity, drag, bounce physics & trajectory arc
    │   └── input.js              # Unified mouse/touch drag & keyboard manager
    └── utils/
        └── math.js               # Shared helper utilities
```

## Controls

- **Mouse / Touch / Stylus**: Drag back to aim direction & power, release to launch
- **Right-click / Esc (while aiming)**: Cancel shot
- **Space / Enter**: Start, resume, or reload the next fruit
- **P / Esc**: Pause or resume
- **R**: Restart run
- **M** (or **SFX** button): Toggle sound effects
- **D** (or **HUD** button): Toggle debug telemetry overlay

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Build for production
npm run build

# Preview the production build
npm run preview
```

> **Windows PowerShell note:** If `npm` is blocked by execution policy, use `npm.cmd` (e.g., `npm.cmd run dev`).
