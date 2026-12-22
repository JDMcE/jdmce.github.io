# jdmce.com

A small, rainy 3D city full of things to break into, set in Glasgow. Static files only, served by GitHub Pages. There is no build step.

| Path | What it is |
| --- | --- |
| `index.html`, `world/` | The 3D city |
| `classic.html`, `web1.html`, `bbs.html` | The Windows 95 site, also reachable from the computer in the workshop |
| `tgm/` | Tetris, also reachable from the arcade |

## Working on it

    python3 -m http.server      # then open http://localhost:8000
    node tgm/test/sim.js        # Tetris engine tests

- `world/js/city.js`: buildings, props, traffic and the visible effect of each hack
- `world/js/hacks.js`: the puzzles and their text
- `world/js/main.js`: camera, input, interface, cutscenes
- `world/js/env.js`: sky, wet ground, river, rain, fireworks
- `world/js/kit.js`: baked lighting, geometry batching

Add `?q=0` to `?q=3` to the address to force a graphics quality. Progress is kept in `localStorage`.

three.js r170 and the fonts are vendored under `world/`, with their licences.
