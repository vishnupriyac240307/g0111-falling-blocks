# G0111 – Falling Blocks

A polished 2D neon arcade falling-block puzzle game built with HTML5, CSS3, JavaScript (ES Modules), HTML5 Canvas, and synthesized Web Audio.

## Features

- **4 Distinct Playable Arenas** with escalating rules, hazards, visual themes, and win conditions.
- **5 Tactical Special Blocks** (Bomb, Lightning, Rainbow, Heavy, and Armored Obstacle) with unique mechanics, particle effects, and screen-shake feedback.
- **Responsive Dual Input**: Keyboard with smooth DAS/ARR horizontal repeat and anti-repeat rotation/hard-drop guards, plus clickable/touch on-screen arcade controls.
- **Synthesized Web Audio**: Zero-dependency procedural SFX for every action plus adaptive synthwave background music with mute and volume controls.
- **Local Persistence**: Tracks all-time high score, per-level best scores, completed stages, and player preferences in `localStorage`.

---

## Levels

| Level | Title | Difficulty | Mechanics & Challenge | Victory Objectives |
| :--- | :--- | :--- | :--- | :--- |
| **LVL 01** | **Block Basics** | Easy | Clean training arena, slow drop speed, standard 7 tetrominoes, interactive training checklist. | Clear **6 rows** |
| **LVL 02** | **Speed Surge** | Medium | Neon horizon arena, progressive speed scaling, periodic Neon Surges, combo multipliers (up to 5x), introduces Bomb/Lightning/Rainbow/Heavy blocks, 120s timer. | Clear **10 rows** & score **2,500+** before time expires |
| **LVL 03** | **Chaos Grid** | Hard | High-pressure digital arena, **6 armored Obstacle Blocks**, periodic **Laser Restricted Zones**, Chaos Overdrive speed surges. | Clear **12 rows**, break **6 Obstacles**, & score **5,500+** |
| **LVL 04** | **Final Block Storm** | Expert | Apex plasma arena, **dynamic Storm Waves** (Storm Front / Hyper Gale / Storm Eye), complex pentomino shapes (`U`, `PLUS`), dual Obstacle bunkers (10 total), Special Chain Reactions. | Clear **16 rows**, break **8+ Obstacles**, & score **10,000+** |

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
│   │   ├── constants.js         # Grid dimensions, piece styles, score constants
│   │   ├── hintAdvisor.js       # Non-mutating stage clue & best-placement advisor
│   │   ├── pieces.js            # Standard + complex shapes, SRS wall kicks, bag generator
│   │   ├── levels.js            # Distinct configurations for Levels 1–4
│   │   ├── storage.js           # localStorage high scores & settings persistence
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
