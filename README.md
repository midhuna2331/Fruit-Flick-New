# Fruit Flick

HTML/CSS/JS cartoon fruit-flicking game featuring the **Fruit Garden Tutorial** and the **Moving Fruit Factory** arena, built with Vite, cohesive SVG sprites, Web Audio SFX, and a fixed-timestep HTML5 Canvas engine.

## Arenas

1. **Fruit Garden Tutorial** (Sunny Orchard)
   - 5 apples & 5 oranges in a 10-shot queue, 60-second timer
   - 2 stationary matching baskets (**APPLES** & **ORANGES**)
   - Match **5** fruits to win (`+10` match, `+5` bank bonus, time & shot bonuses)

2. **Moving Fruit Factory** (Industrial Juice Factory)
   - Distinct cartoon factory background with skylights, brass pipes, spinning gears, and caution floor
   - 3 non-overlapping moving baskets: upper & lower counter-moving **conveyor rails** (`APPLES`, `ORANGES`) plus a right-side vertical **hydraulic lift** (`MELONS`)
   - 2 alternating launch decks (**DECK A** lower platform & **DECK B** suspended crane deck)
   - Moving vertical **bumper barrier gate** (`CLANG!` bounce & recoil) and patrolling spinning **saw hazard** (`SPLAT!` impact, screen shake & hitstop)
   - Balanced randomized 3-fruit spawning (`apple`, `orange`, `watermelon`) with no back-to-back repeats
   - Visual challenge indicators (`MOVING TRACKS`, `BARRIER & SAW`, `DECK 1/2`, `3 FRUITS`) and live basket motion chevrons
   - Match **7** fruits in **12 shots** & **75 seconds** (`+15` match, `+5` moving bonus, `+10` bank bonus)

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
