![Flick: Lunch is on the line.](public/assets/img/og-image.jpg)

# Flick

> **Lunch is on the line.**

[![Play Flick](play-the-game.svg)](https://flick.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/flick/)

A game about flicking paper, built with three.js. Crumple a sheet into a ball, flick it across the lunch tables of the school canteen, and put it between two juice boxes in as few flicks as you can.

There are six days, each with its own lunch in the way, and nine papers: lined, graph, newspaper and six colours.

| Day | What's in the way |
| --- | --- |
| Monday | One gap between the tables |
| Tuesday | A tray and a jug of water |
| Wednesday | A third table, two trays and a pool of custard |
| Thursday | Two jugs, a tray and some spilt milk |
| Friday | A wall of milk cartons, two trays, a jug, more custard |
| Weekend | The canteen is shut, so why are you even here? Stools up on the tables, wet floor polish and the narrowest goal |

The ball bounces and rolls on from where it lands. Trays knock it about, custard stops it dead, and milk and polish let it slide. If it falls off the table, it goes back to where it was, and the flick still counts. A hard hit knocks a juice box over, but it stands up again. You can go through from either side and at any height. Your best is saved for each day, and adds up to a best week once you've done all six.

| | Touch | Mouse | Keyboard |
| --- | --- | --- | --- |
| Flick | Swipe up and let go | The same, with the button held | Hold Space, then let go |
| Aim | Slant the swipe | The same | ← → or A and D |
| Pause / take a screenshot | Buttons, top right | Buttons, top right | P or Escape / C |
| Start the day again | In the pause menu | In the pause menu | R |
| Change paper or day | In the pause menu, or after a goal | The same | N |
| Mute | Button, top left | Button, top left | M |

A longer swipe, or a longer hold, goes further. To cancel a swipe, stop before you lift your finger. To cancel a hold, press Escape. With the keyboard, dots show the first half of the flick. Phones that can vibrate do so when you flick and when you score.

It's in the same school as [Whoosh](https://github.com/trovster/whoosh) and [Crumple Zone](https://github.com/trovster/crumple-zone).

## Development

Use Node 24 (`.nvmrc`). Run `npm ci`, then `npm run dev`. `npm test` checks the ball, the goal, the scores and 600 random flicks. It also checks that you can't get stuck anywhere on the tables, and that imitation players finish every day in a sensible number of flicks. `npm run build` type-checks and builds `dist/`.

Add these to the URL to jump to a view:

- `?day=monday|tuesday|wednesday|thursday|friday|weekend` and `?paper=lined|graph|news|red|orange|yellow|green|blue|pink` choose for you.
- `?at=flick` skips the opening, and `?at=goal` starts just in front of the juice boxes.
- `?touch` shows the touch hints on a computer.
- `?stats` shows the frame rate, the triangles and where the ball is.

`window.game` is available in development.

## How it works

To change a day or add one, edit its tables, lunch, spills and goal in `src/sim/Days.ts`. The canteen you see is drawn from the same table as the canteen you hit.

- `src/sim/`: the days, the ball and the score. It doesn't use three.js and runs on a fixed 60 Hz step, so tests can replay it exactly.
- `src/game/`: the paper (`Papers.ts`), the sheet and the ball it becomes (`BallView.ts`), the canteen (`CanteenView.ts`), the trail, the controls, the vibration, the synthesised sound, and the camera and game loop (`Game.ts`).

If a device can't keep up, the game draws fewer pixels.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` tests, builds and deploys the game on every push to `main`. Set the repository's Pages source to **GitHub Actions**. It gets the public URL and base path from GitHub, so it works at a repository path and at a custom domain. To build for a particular URL by hand:

```sh
VITE_SITE_URL=https://example.com/flick/ npm run build -- --base=/flick/
```

The build also emits `sw.js`, which stores the whole game so that it plays offline after the first visit (on https or localhost).

## Assets

The paper and the canteen are built in code, and the sound is synthesised, so there are no models, textures or recordings to download. The logo, icons and social card are described in [docs/artwork.md](docs/artwork.md). The lettering is [Outfit](https://github.com/Outfitio/Outfit-Fonts) (SIL Open Font License). The licences are in `public/assets/licenses/`.
