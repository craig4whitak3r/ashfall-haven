# Ashfall Haven

A Township-style post-apocalyptic town builder for the browser. Clear the rubble, grow food, raise animals, repair ruined buildings, and turn an ash-covered settlement into a haven — one harvest, one order, one survivor at a time.

Built as a static HTML/CSS/JavaScript game with [Phaser 3](https://phaser.io/) (v3.60.0, MIT) loaded from the jsDelivr CDN. No build step, no server, no account. Mobile-first and designed to play well on iPhone, but equally at home with a mouse on desktop.


## Features

- **Open, spaced-out map** — a 28×22 hand-painted world of meadows, forest edges, a river and pond, with roads and a plaza that never run under buildings. Pan and pinch-zoom; the farm sits in its own meadow.
- **Free placement & moving** — drag new buildings to any open spot, and long-press (or use Move) to relocate buildings, fields and pens any time. Green means it fits.
- **Calm, minimal screen** — no labels or captions over the town; small status icons and progress rings only, a slim one-row HUD, and a bottom menu that fits the phone.
- **Clear rubble** to free up land and recover useful scrap.
- **Farming** — plant and harvest crops on real-timestamp timers, so growth continues while you're away.
- **Animals** — keep chickens, cows, goats, and pigs for eggs, milk, wool, and more.
- **Scavenging expeditions** — send survivors out into the ash to bring back supplies.
- **Repair and build** — shelter, farm, workshop, water pump, watchtower, market, bakery, dairy, textile workshop, and clinic.
- **Production queues** — turn raw ingredients into baked goods, dairy products, cloth, medicine, and other finished goods.
- **Survivor and trader orders** — fulfil orders for bottle caps and XP.
- **Levels and unlocks** — earn XP, level up, and unlock new buildings, crops, animals, and recipes.
- **Population and food needs** — house survivors and keep them fed as your haven grows.
- **Friendly defence events** — occasional events that test your watchtower and reward a well-prepared town. No gore, no permadeath — this is a cosy apocalypse.
- **Tutorial and quests** to guide your first sessions, plus HUD, build, orders, and barn panels to run everything from.

## How to play

1. **Follow the hint line** at the top — it suggests your next job (dismiss it any time).
2. **Clear rubble** to open up plots and recover scrap for repairs.
3. **Plant crops** and wait for them to grow (timers use real time, so check back later).
4. **Feed animals** and collect what they produce.
5. **Repair and build** production buildings, then queue goods in them — for example, wheat into flour, flour and eggs into baked goods.
6. **Complete survivor and trader orders** from the orders panel to earn caps and XP.
7. **Spend caps** on new buildings, animals, and expansions; **level up** to unlock more.
8. **House and feed your population** — more survivors means more hands and more mouths.
9. **Send scavenging expeditions** for supplies you can't make yet, and keep your watchtower ready for defence events.
10. **Work through quests** for steady goals and rewards.

## Controls

### Touch (iPhone / mobile)

- **Drag** with one finger to pan around the town.
- **Pinch** with two fingers to zoom in and out.
- **Tap** a plot, building, animal, or panel button to select it and see its actions.
- Use the **HUD buttons** to open the build menu, orders, barn/inventory, and quests.

### Mouse (desktop)

- **Click and drag** to pan around the town.
- **Scroll wheel** to zoom in and out.
- **Click** a plot, building, animal, or panel button to select it and see its actions.

## Run locally

The game is fully static, so any static file server works. From the project root:

```bash
# Python 3
python3 -m http.server 8000
```

Then open <http://localhost:8000> in your browser.

Or, if you prefer Node:

```bash
npx serve .
```

Then open the URL it prints (usually <http://localhost:3000>).

> Opening `index.html` directly from disk (`file://`) may not work in every browser due to asset-loading restrictions — a local server as above is recommended. Phaser 3 loads from the jsDelivr CDN, so an internet connection is needed for the engine (sprite art is embedded in the repo).

## Deploy to GitHub Pages

1. Push this repository to GitHub.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select the `main` branch and the `/ (root)` folder, then save.
5. Your game will be live at `https://<your-username>.github.io/<repository-name>/`.

## Project structure

```text
ashfall-haven/
├── index.html                  # Entry point — loads Phaser 3 from CDN and the game
├── css/style.css               # HUD, menus and sheet styling (mobile-first)
├── js/data.js                  # Items, crops, animals, buildings, recipes, quests
├── js/game.js                  # Phaser scene, town rendering, UI panels, save system
├── js/assets-data-1.js … -26.js # Painted sprite art embedded as WebP data URIs, split for upload limits
├── assets/licenses/            # Licence files for the bundled art packs
├── README.md
├── CREDITS.md
├── LICENSE                     # MIT licence for the code
└── .gitignore
```

## Saves

Your town is saved automatically in your browser's **localStorage** on the device and browser you're playing in. Production, crop, animal, and expedition timers are based on real timestamps, so they keep progressing while the game is closed.

- Saves are **per browser / per device** — they don't sync between your phone and desktop.
- Clearing your browser's site data will delete your save.
- To **reset** and start a fresh haven, use the reset option in the game's settings if present, or clear the site's localStorage for the game's origin in your browser settings, then reload.

## Roadmap

Ideas for future updates, roughly in order of appetite:

- [ ] Screenshot in this README
- [ ] Short gameplay GIF
- [ ] More crops, recipes, and production chains
- [ ] Additional buildings and town decorations
- [ ] Seasonal / weather events (ash storms, acid rain, clear-sky days)
- [ ] More survivor characters with names, traits, and story quests
- [ ] Expanded scavenging map with multiple expedition destinations
- [x] Sound effects (WebAudio)
- [ ] Ambient music
- [ ] Save export / import (copy a save code between devices)
- [ ] Accessibility options (larger text, reduced fog/motion)
- [ ] Offline support via a service worker (PWA install on iPhone)

## Credits

Art v2 is original generated hand-painted sprites made for this project, plus Kenney Food Kit icons (CC0); the engine is Phaser 3 (MIT), and some crop/UI details are drawn in code. Full details are in [CREDITS.md](CREDITS.md).

Ashfall Haven is an original game inspired by the town-builder genre. It contains no assets from Township or any other Playrix game.

## Licence

The code in this repository is released under the [MIT Licence](LICENSE). Kenney's icons remain CC0 1.0 — see [CREDITS.md](CREDITS.md).
