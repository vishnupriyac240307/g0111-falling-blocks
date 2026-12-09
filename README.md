# G0111 – Falling Blocks

A polished 2D neon arcade falling-block puzzle game built with HTML5, CSS3, JavaScript (ES Modules), HTML5 Canvas, and synthesized Web Audio.

## Features

- **10 Distinct Playable Arenas + Endless Survival Mode** with escalating rules, hazards, visual themes, and wave progression.
- **5 Tactical Special Blocks** (Bomb, Lightning, Rainbow, Heavy, and Armored Obstacle) with unique mechanics, particle effects, and screen-shake feedback.
- **Hold Pocket & 3-Piece Next Queue** for strategic piece banking and combo planning.
- **Responsive Dual Input**: Keyboard with smooth DAS/ARR horizontal repeat, CW/CCW/180° SRS rotations, anti-repeat guards, and clickable/touch on-screen arcade controls.
- **Synthesized Web Audio**: Zero-dependency procedural SFX for every action plus adaptive synthwave background music with mute and volume controls.
- **5 Dynamic Visual Themes + Retro CRT Filter**: Switch live between **Neon Void**, **Cyber Synth**, **Emerald Matrix**, **Solar Plasma**, and **Arctic Frost** palettes with matching canvas atmospheres and an optional CRT scanline overlay.
- **Stage Hint Budget, Coach Mode & Snap Assist**: 3 tactical hints per stage with canvas target beacons, optional live **Auto-Clue Coach**, 2-step next-piece lookahead clues, interactive **Snap** alignment, Game Over tactical debriefs, plus a `+500` No-Hint Mastery bonus when cleared unaided.
- **Career Profile, Filters & 8 Achievement Medals**: Track lifetime rows, combos, obstacles smashed, and Rainbow clears; filter Stage Select cards by hazard type; and unlock 8 arcade achievement medals with live toast notifications.
- **Local Persistence & Progression**: Tracks all-time & Endless high scores, 1–3 star stage ratings, campaign mastery bar, optional Strict Progression lock, customizable key bindings, and audio/visual preferences in `localStorage`.
- **Mobile Touch Gestures & Offline PWA**: Supports direct canvas swipe/tap gestures (`touch-action: none`), shareable score card copy, and offline play via Service Worker (`sw.js`).

---

## Levels

| Level | Title | Difficulty | Mechanics & Challenge | Victory Objectives |
| :--- | :--- | :--- | :--- | :--- |
| **LVL 01** | **Block Basics** | Easy | Clean training arena, slow drop speed, standard 7 tetrominoes, interactive training checklist. | Clear **6 rows** |
| **LVL 02** | **Combo Ignition** | Easy | Introduces Bomb & Rainbow blocks plus consecutive row-clear Combo multipliers. | Clear **8 rows** & score **1,400+** |
| **LVL 03** | **Speed Surge** | Medium | Neon horizon arena, progressive speed scaling, Neon Surges, full special arsenal, 120s timer. | Clear **10 rows** & score **2,500+** before time expires |
| **LVL 04** | **Armored Breach** | Medium | Reactor bay with **4 armored Obstacle Blocks** and Bomb/Lightning demolition cadence. | Clear **10 rows**, break **4 Obstacles**, & score **3,600+** |
| **LVL 05** | **Chaos Grid** | Hard | High-pressure digital arena, **6 Obstacle Blocks**, periodic **Laser Restricted Zones**, Chaos Overdrive surges. | Clear **12 rows**, break **6 Obstacles**, & score **5,500+** |
| **LVL 06** | **Heavy Gravity** | Hard | High-G sector with elevated **2.2x Heavy Blocks**, Gravity Spike surges, **4 Obstacles**, 135s timer. | Clear **13 rows**, break **4 Obstacles**, & score **6,500+** |
| **LVL 07** | **Prism Nexus** | Hard | Spectrum chamber with **8 staggered Obstacles** and boosted Rainbow/Bomb **+400 Chain Reactions**. | Clear **14 rows**, break **6 Obstacles**, & score **7,800+** |
| **LVL 08** | **Laser Fortress** | Expert | Twin-wall **8 Obstacle** fortress, frequent dual-column Laser Lockouts, Fortress Surges. | Clear **15 rows**, break **7 Obstacles**, & score **9,000+** |
| **LVL 09** | **Cyber Vortex** | Expert | Unlocks complex pentominoes (`U`, `PLUS`), cycling Storm Waves, **9 Obstacles**, 150s timer. | Clear **16 rows**, break **8 Obstacles**, & score **10,500+** |
| **LVL 10** | **Final Block Storm** | Master | Apex plasma arena, **Storm Waves** (up to 1.85x), complex shapes, dual Obstacle bunkers (10 total), laser lockouts. | Clear **18 rows**, break **8+ Obstacles**, & score **12,500+** |

---

## Special Blocks

- **Bomb Block (`BLAST`)**: Detonates a 13-cell plasma blast on impact, shattering nearby blocks including armored **Obstacle Blocks** (and triggering a **+400 Chain Reaction** when hitting a locked Rainbow cell).
- **Lightning Block (`COLUMN ZAP`)**: Discharges a vertical bolt down its entire landing column, clearing all blocks and **Obstacle Blocks** in that column.
- **Rainbow Block (`PRISM FILL`)**: Wildcard catalyst — bridges up to **3 empty gaps** in its landing row (when unblocked by Obstacles) for an immediate prismatic clear, or locks as a `+250` bonus cell.
- **Heavy Block (`2.2x DROP`)**: Dense 3-cell alloy that falls **2.2× faster** than standard speed; awards `+90` control bonus on placement.
- **Obstacle Block (`ARMORED`)**: Immune to normal horizontal row clearing; must be dismantled using **Bomb** or **Lightning** blocks.

---

## Controls

| Action | Keyboard | On-Screen |
| :--- | :--- | :--- |
| Move Left | `←` or `A` | `◀` |
| Move Right | `→` or `D` | `▶` |
| Rotate Clockwise | `↑` or `W` | `↻` |
| Rotate Counter-Clockwise | `Z` or `Q` | `↺` |
| 180° Flip | `X` | — |
| Hold / Swap Piece | `C` or `Shift` | `HOLD` / Hold Pocket |
| Soft Drop (Accelerate) | `↓` or `S` | `▼` |
| Hard Drop (Instant Lock) | `Space` | `DROP` |
| Stage Clue & Target Hint | `H` | `Hint (H)` / `Clue (H)` |
| Pause / Resume | `P` or `Esc` | `Pause` button |
| Restart Level | `R` | `Restart` button |

---

## Project Structure

```text
g0111-falling-blocks/
├── index.html                   # Semantic HTML5 shell, HUD, and native <dialog> modals
├── package.json                 # Local serve & Node test scripts
├── .gitignore
├── README.md
├── styles/
│   └── main.css                 # Layered neon arcade CSS, tokens, responsive layout
├── src/
│   ├── main.js                  # Game loop (requestAnimationFrame) and subsystem wiring
│   ├── engine/
│   │   ├── achievements.js      # 8 arcade achievement medals & unlock evaluator
│   │   ├── constants.js         # Grid dimensions, piece styles, score constants
│   │   ├── hintAdvisor.js       # 2-step stage clue, snap advisor & Game Over debrief
│   │   ├── pieces.js            # Standard + complex shapes, SRS wall kicks, bag generator
│   │   ├── levels.js            # Distinct configurations for Levels 1–10
│   │   ├── storage.js           # localStorage stats, stars, themes & settings persistence
│   │   ├── themes.js            # 5 live CSS & Canvas visual theme palettes
│   │   └── gameEngine.js        # Core 2D physics, collision, row clear, specials, objectives
│   ├── audio/
│   │   └── soundEngine.js       # Web Audio API SFX & adaptive synthwave music
│   ├── render/
│   │   ├── particles.js         # Particles, shockwaves, lightning bolts, popups, fireworks
│   │   └── canvasRenderer.js    # HiDPI 2D Canvas renderer for arenas, blocks, and previews
│   ├── input/
│   │   └── inputController.js   # Keyboard (DAS/ARR) & pointer/touch controls
│   └── ui/
│       └── uiController.js      # Menu, HUD progress, Level Intro/Pause/Victory dialogs
└── tests/
    └── engine.test.js           # Node unit & multi-level gameplay verification suite
```

---

## Installation & Running Locally

No external npm dependencies or build steps are required. Because the game uses native ES Modules (`<script type="module">`), serve the directory over a local HTTP server:

```bash
# Clone the repository
git clone <your-repo-url>
cd g0111-falling-blocks

# Option 1: Using npm script (Python 3 HTTP server)
npm start
# Then open http://localhost:8080

# Option 2: Using Node static server
npx serve .
```

### Running Automated Engine Tests

Requires Node.js 20+:

```bash
npm test
```
