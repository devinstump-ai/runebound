# In-match artwork

The TypeScript files here contain the editable artwork. Indexed pixel rows, palettes and deterministic terrain painters produce the same assets on each browser. No image downloads or asset compiler are needed for the battlefield.

| Source | What to edit |
| --- | --- |
| `pixel.ts` | Integer pixel brushes, packed sprite pages, glow textures and the seeded scenery generator |
| `actors.ts` | Hero armor, helmets, walking cycles and weapons, three types of minion, wolf and Fen Wyrm |
| `stone.ts` | Towers, floating core crystals, health relics, ruins and braziers |
| `land.ts` | Frostfall Bridge, The Fractured Kingdom and placements based on shared map geometry |
| `magic.ts` | Projectiles, telegraphs, hit particles, combat text, ping markers and status effects |
| `items.ts` | 26 inventory glyphs keyed by the equipment IDs in `shared/items.ts` |
| `../world.ts` | Camera culling, depth order, light compositing, world labels and the visual fog layer |

## Editing sprites

Each character in a row stands for one source pixel. A dot leaves it transparent. The drawing's palette maps each other character to a color. Hero art uses `X` for the outline, `d c f l` for four cloth values from dark to light, `s a h` for metal, `g` for trim and `e` for magic. Item palettes are separate. Draw within a 14 by 14 grid for items, which leaves a transparent margin in their 16 by 16 canvases.

For a new hero, add its ID to the shared definition and supply a palette, helmet and weapon in `actors.ts`. The `HeroId` type checks coverage of all three tables. Choose the correct hand grip in `drawHero` and adjust both front and back silhouettes. Inspect idle, walking and attack frames facing each quadrant.

## Coordinates and performance

One terrain pixel covers two world units. Actor anchors sit between the feet. Collision geometry, lane paths and objective locations belong in `shared/maps.ts`. Keep decorative scenery inside a walkable lane visually low so players can read movement.

The `tile` helper caches a rectangular region of a 1024 by 1024 canvas. Use a bounded key made from a sprite name, palette, pose or frame index. Continuous values such as aim and time belong in the draw pass. The server filters unseen opponents before sending a frame. The lower-resolution fog mask on the client only illustrates team vision.
