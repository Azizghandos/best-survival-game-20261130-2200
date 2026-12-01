<!-- SPDX-License-Identifier: MIT -->
# Emberfall Vale

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![make.fun rank](https://make.fun/badge/best-survival-game-20261130-2200/Azizghandos/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![make.fun reward](https://make.fun/badge/best-survival-game-20261130-2200/Azizghandos/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A top-down survival game set in a pine vale. You are Wren, a hooded forager
with one goal: **survive the nights**.

**By day**, gather wood, stone, berries and fiber from the trees, rocks,
berry bushes and flax tufts of the vale, and eat to keep hunger up.
**Before dusk**, build a campfire (light + warmth + cooks meat), spike
fences and torches. **At night**, shade wolves slip out of the dark and
circle your firelight — drive them off with your spear and gather the
ember-meat they drop.

## How to play

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| E | Gather the nearest tree, rock, bush or tuft |
| 1 / 2 / 3 | Select campfire / spike fence / torch to build |
| Click | Place the selected building, or swing your spear |
| Space | Swing your spear |
| Q | Eat (cooked roast, then berries, then raw meat) |
| C | Cook raw meat at a campfire |
| P | Pause · M | Mute · R | Restart after game over |

Survive as many days as you can. Hunger drains; starving drains health.
Stay fed and warm when health is high. The wolves only hunt at night and
flee at dawn — but each night brings one more.

## Run it

Serve `game/` as static files — no build step, no network, no libraries:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

## Build the submission

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` there. Running it twice produces byte-identical
output.
