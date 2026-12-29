# Fruit Flick

HTML/CSS/JS cartoon fruit-flicking game featuring the **Fruit Garden Tutorial**, built with Vite, cohesive SVG sprites, Web Audio sound effects, and a fixed-timestep HTML5 Canvas engine.

## Fruit Garden Tutorial

- **Fruits**: 5 apples and 5 oranges in a 10-shot queue (`NEXT` preview shown beside the slingshot)
- **Baskets**: Stationary matching **Apples** and **Oranges** baskets with rim, side-wall, and mouth collision detection
- **Rules**: Match **5 fruits** into their matching baskets within **10 shots** and **60 seconds**
- **Scoring**: `+10` per match, `+15` with a wall/ceiling bank shot, plus remaining time & shot bonuses on victory

## Project Structure

```text
├── index.html                    # Entry point, HUD, and Win/Lose overlays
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
    └── game/
        ├── engine.js             # Fixed-timestep loop & tutorial round rules
        ├── levels.js             # Tutorial level config & shot queue
        ├── physics.js            # Gravity, trajectories & basket collisions
        ├── viewport.js           # Responsive canvas, DPR, and virtual-space scaling
        ├── renderer.js           # Layered sprites, badges, arcs & floating popups
        ├── assets.js             # Reusable sprite manifest, loader & drawSprite()
        ├── audio.js              # Procedural cartoon SFX & custom audio loader
        ├── state.js              # State machine, shots, timer, outcome & best score
        └── input.js              # Unified mouse/touch drag & keyboard manager
```

## Controls

- **Mouse / Touch / Stylus**: Drag back to aim direction & power, release to launch
- **Right-click / Esc (while aiming)**: Cancel shot
- **Space / Enter**: Start, resume, or advance after a shot settles
- **P / Esc**: Pause or resume
- **R**: Restart round
- **M** (or **SFX** button): Toggle sound effects
- **D** (or **HUD** button): Toggle debug telemetry overlay

## Getting Started

```bash
npm install
npm run dev
npm run build
npm run preview
```

> **Windows PowerShell note:** If `npm` is blocked by execution policy, use `npm.cmd` (e.g., `npm.cmd run dev`).
