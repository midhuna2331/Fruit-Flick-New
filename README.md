# Fruit Flick

HTML/CSS/JS cartoon fruit-flicking game featuring the **Fruit Garden Tutorial** and the **Moving Fruit Factory** arena, built with Vite, cohesive SVG sprites, Web Audio SFX, and a fixed-timestep HTML5 Canvas engine.

## Arenas

1. **Fruit Garden Tutorial** (Sunny Orchard)
   - 5 apples & 5 oranges in a 10-shot queue, 60-second timer
   - 2 stationary matching baskets (**APPLES** & **ORANGES**)
   - Match **5** fruits to win (`+100` correct, `-50` wrong basket, `+25` bank bonus, target score `500`)

2. **Moving Fruit Factory** (Industrial Juice Factory)
   - Distinct cartoon factory background with skylights, brass pipes, spinning gears, and caution floor
   - 3 non-overlapping moving baskets: upper & lower counter-moving **conveyor rails** (`APPLES`, `ORANGES`) plus a right-side vertical **hydraulic lift** (`MELONS`)
   - 2 alternating launch decks (**DECK A** lower platform & **DECK B** suspended crane deck)
   - Moving vertical **bumper barrier gate** (`CLANG!` bounce & recoil), patrolling spinning **saw hazard** (`SPLAT!` impact, screen shake & hitstop), and bounded **swinging rotating barrier** (`SWING`)
   - Balanced randomized 3-fruit spawning (`apple`, `orange`, `watermelon`) with no back-to-back repeats
   - Visual challenge indicators (`SPEED 1.0×`, `PATROL`/`WAVE`/`PULSE`, `DECK 1/2`, `3 FRUITS`) and live basket motion chevrons
   - Adjustable speed / difficulty presets (**Normal `1.0×`**, **Fast `1.35×`**, **Turbo `1.7×`**) switching basket speed, obstacle patterns, and score multipliers
   - Live **shot tracking pips** (match, wrong, miss, hazard, flying, pending), streak bonuses, and final accuracy %
   - Match **5** fruits in **9 shots** & **55 seconds** (`+100` correct, `-50` wrong basket, `+20` moving bonus, `+25` bank bonus, `+15 × streak`)
   - **Objectives & Star Rewards**: 1★ Match 5 · 2★ Score `550+` or Accuracy `65%+` · 3★ Both — completing Level 2 automatically unlocks **Level 3**

3. **Colorful Fruit Market** (Level 3 — unlocks after completing Level 2)
   - Festive sunlit town-square bazaar background with striped bunting, pastel shops, hanging lanterns & cobblestone plaza
   - Unique **center-stage bi-directional launch stand** (`PLAZA`) firing both **left and right**
   - 4 organized matching stall baskets under color-coded striped awnings: **APPLES** (`CLASSIC`), **ORANGES** (`BOUNCY`), **BERRIES / STRAWBERRIES** (`LIGHT`), and **BANANAS** (`SPIN`)
   - Patrolling overhead **SIGN** barrier (`x: 485..795`)
   - Match **5** fruits in **8 shots** & **50 seconds** (`targetScore: 750`, `targetAccuracy: 70%`)
   - **Consecutive-Hit Combo Multipliers**: `1×` → `1.5×` (`+25`) → `2×` (`+50`) → `2.5×` (`+75`) → `3×` MAX (`+100`) with animated combo banners, HUD pill, and pitch-escalating chimes

4. **Dangerous Fruit Factory** (Level 4 — unlocks after completing Level 3)
   - Charred-slate & crimson industrial foundry with glowing furnace vents, animated rotating red siren cones, rising steam wisps, and drifting embers
   - 3 **smaller, faster moving targets** (`126×78` / `124×76`: `APPLES`, `ORANGES`, `BERRIES`) with calibrated `mouthScale: 0.42` so catches remain fair and rewarding
   - 3 staggered launch decks (`FORGE A` low floor, `FORGE B` high catwalk, `FORGE C` mid ledge)
   - 6 strategically positioned obstacles running **distinct patterns simultaneously**: `GATE 1` (`pulse`), `GATE 2` (`wave`), `ZIGZAG` mini-gate (2D diagonal bounce box), `SAW 1` (`patrol`), `SAW 2` (`pulse`), and `SPINNER` (continuous rotating paddle)
   - Hazard warning triangle indicators & `SMALL TARGETS` / `SPEED` / `6 OBSTACLES` / `FORGE 1/3` chips
   - Match **4** fruits in **7 shots** & **45 seconds** (`targetScore: 700`, `targetAccuracy: 70%`) — completing Level 4 automatically unlocks **Level 5**

5. **Royal Harvest Finale** (Level 5 — unlocks after completing Level 4)
   - Grand bazaar finale featuring all 4 core fruits, 4 tighter market stall baskets, waving overhead `BANNER` barrier, and counter-rotating `CROWN` paddle
   - Match **5** fruits in **8 shots** & **50 seconds** (`targetScore: 950`, `targetAccuracy: 75%`, `+25`/remaining shot reward)

## Fruit Types & Physics Identities

| Fruit | Identity Color | Trait | Gravity | Drag | Bounce | Spin | Base Pts |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Apple** | Crimson (`#ef4444`) | `CLASSIC` | `1.00×` | `0.12` | `0.64` | `0.0085` | `10` |
| **Orange** | Tangerine (`#f97316`) | `BOUNCY` | `1.08×` | `0.10` | `0.72` | `0.0095` | `10` |
| **Strawberry** | Berry Rose (`#e11d48`) | `LIGHT` | `0.88×` | `0.15` | `0.56` | `0.0110` | `14` |
| **Banana** | Golden (`#eab308`) | `SPIN` | `0.95×` | `0.11` | `0.60` | `0.0125` | `12` |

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
