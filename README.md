# Autochess (v0.1 rules + playtest framework)

An original auto-battler played in the browser. This repo holds:

- `packages/engine` – the game rules in pure TypeScript (no browser or Node APIs), so the same code can run in the browser today and on a multiplayer server later. Shop, shared element pools, bench/board, economy, traits, Champion, combat, rounds, bots and the 1v1 practice tool all live here.
- `packages/client` – the browser client (Vite + plain TypeScript/SVG): hex board, drag-and-drop bench, shop, HUD, trait meters and animated combat replays. Units are drawn as placeholder tokens (element colour + class symbol) until real art exists.
- `content/roster.json` – the real unit roster and bot builds. It has 20 units so far (Fire, Electric, Wind and Ice, five classes each); every other element/class pairing is a placeholder that can be bought, upgraded, fielded and counts for traits, but does nothing in combat.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install        # once
npm test           # run the rules test suite
npm run dev        # start the game, then open the printed link (http://localhost:5173)
```

`npm run build` makes a static site in `packages/client/dist` that can be hosted anywhere (GitHub Pages, Netlify, itch.io) and shared as a link.

## Adding the roster

Fill `content/roster.json` with units and bot builds. The schema is `Roster` in `packages/engine/src/types.ts`; one entry per element/class pairing:

```json
{
  "id": "fire_tank", "label": "Your unit name", "element": "Fire", "cls": "Tank",
  "health": 750, "armor": 40, "magicResist": 40, "attackPower": 45, "attackSpeed": 0.6, "range": 1,
  "startCooldownMs": 3000, "cooldownMs": 8000,
  "ability": { "id": "fire_tank_ability", "kind": "active", "targeting": "self",
               "effects": [{ "type": "shield", "who": "self", "flat": 150, "durationMs": 4000 }] },
  "basicAttack": { "igniteEveryN": 2 }
}
```

Abilities that the generic effects can't express use a scripted kit instead: `"kit": "windCaster", "params": { ... }` (the kit list and the parameter names each one needs are in `KITS` and `KIT_PARAMS` in the engine). The Electric, Wind and Ice units work this way.

The client validates the file at start-up and shows any problems. `packages/engine/src/fixtures.ts` has invented test units that show every hook (Ignite, Electric enhanced effects, Water repeat, dashes, taunts…). They are only for tests and the "Test fixtures (dev check only)" option on the setup screen.

All balance numbers (economy, damage, trait tables, bot luck limits) are data in `packages/engine/src/config.ts`.

## Rules decisions

See [RULES.md](RULES.md) for the defaults chosen where the design draft left things open.
