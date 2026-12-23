# RUNEBOUND

[Play RUNEBOUND in your browser](https://runebound-lvs2.onrender.com) · [How to play](#controls)

A desktop browser action MOBA for two or six players. Pick Vanguard, Berserker, Ranger, Arcanist, Shade or Warden. Escort your minions, break the towers and destroy the enemy core. Equipment and levels reset each match.

| Arena | Rules | Target length |
| --- | --- | --- |
| The Fractured Kingdom · 3v3 | Three lanes, fog of war, jungle camps, a neutral boss and shopping at base | 15–25 minutes |
| Frostfall Bridge · 1v1 | One lane, two towers per side, health relics and a level-three start. Buy before departing spawn and after respawning. | 5–12 minutes |

## Play locally

Only the host needs **Node.js 24.2 or later**. From the repository root, run the following command or double-click **Start-Runebound.cmd** on Windows.

```sh
node tools/local.mjs
```

Open [http://127.0.0.1:2567](http://127.0.0.1:2567) and keep the terminal open. Choose **Practice** for AI opponents, or select **Play** and choose a public or private room. Share the six-character room code with another browser on the same server. Pick heroes and ready up. The host can fill vacant seats with AI.

The loopback address works only on the host. For a temporary public playtest, install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) on the host and run `node tools/local.mjs tools/playtest.mjs` or **Host-Playtest.cmd**. Anyone with the resulting URL can visit the site. Use a private room for invited players. Press Ctrl+C to close the tunnel.

## Controls

| Input | Action |
| --- | --- |
| WASD, mouse | Move and aim independently |
| Hold left click | Repeat primary attack |
| Q, E, R · 1, 2, 3 | Cast abilities · upgrade the corresponding ability |
| F · Space | Ultimate from level five · dodge |
| B · P | Recall in 3v3 · equipment shop |
| Hold Tab · Esc | Scoreboard · close shop or open settings |
| Left drag on minimap · right click on map or field | Inspect terrain · ping teammates |

## Build and host

The installed build uses TypeScript, Vite, Phaser 3 and Colyseus over WebSockets. Use Node 24 and npm.

```sh
npm install
npm run check
npm run build
npm start
```

The Node process serves both the built site and multiplayer connections. Keep one instance running and forward WebSocket upgrades to it. A static file host alone cannot run matches.

### Render free web service

1. Connect this GitHub repository to a [Render Web Service](https://render.com/docs/web-services). Choose the Node runtime, Free instance and one instance.
2. Set the build command to `npm install --include=dev && npm run build`, start command to `npm start` and health check path to `/healthz`.
3. Set `NODE_VERSION=24`, `HOST=0.0.0.0` and `TRANSPORT=colyseus`. Leave `PORT` to Render. The server reads Render's public URL automatically. For a custom domain set `ORIGIN` to the exact HTTPS origin, such as `https://game.example.org`. Leave `SERVE_SOURCE` unset.
4. After deployment, open the assigned HTTPS address and check `/healthz` for a healthy transport. From a checkout with dependencies installed, run `npm run verify -- https://YOUR-SERVICE.onrender.com` against your service. This opens two temporary guest sessions and checks an invite, movement and shielding. Finish the check with browsers on two different networks.

Render's [free service](https://render.com/docs/free) can sleep after 15 idle minutes. Allow time for a cold start. Redeploys and restarts end in-memory matches. For containers, the default `Dockerfile` builds the installed stack. `Dockerfile.playtest` runs the bundled source path. See `.env.example` for process environment settings.

## Architecture

- `server/` owns guest sessions, matchmaking, AI, input validation, combat, economy and victory. The simulation runs at 30 ticks per second and sends up to 15 compressed player-specific snapshots per second.
- `shared/` defines maps, heroes, abilities, items and network types. `client/` handles input prediction, interpolation, rendering, HUD and audio. Art lives in `client/art/` and `public/`.
- `tools/local.mjs` runs the same simulation with Canvas 2D and the vendored WebSocket transport. It needs no package installation. The installed build uses Phaser and the Colyseus adapter.

## Tests and verification

```sh
node tools/local.mjs --test tests/sim.test.ts tests/network.test.ts
```

For browser tests, install dependencies and Chromium. The following commands explicitly select the source transport for the browser harness.

```sh
npm install
npx playwright install chromium
node tools/local.mjs tests/browsers.mjs
node tools/local.mjs tests/kingdom-browser.mjs
```

Run `npm test` with installed dependencies to exercise the default installed transport. Long matches use an accelerated test clock while retaining the same simulation steps and core-destruction rules.

Local WebSocket tests completed a two-client duel and a six-client kingdom match with consistent final scores. They also covered mixed AI and human seats, fog, reconnects, guest isolation, rate limits and rematches. These results apply to the bundled path. A hosted Colyseus match across separate internet connections still needs verification.

## Alpha limits

Guest sessions and rooms live in one process. Reopen the same browser tab within 90 seconds during a match or 30 seconds in a lobby to reclaim a disconnected seat. AI covers dropped players during play. Explicitly leaving gives up the seat. Balance, match duration and frame rate vary with play and hardware. The game expects a keyboard and mouse.
