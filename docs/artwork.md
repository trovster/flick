# Flick artwork

```sh
node brand/make.mjs    # the logo, the loading screen and the icon, as SVG
npm run artwork        # those, the icons, the social card and the launch images
npm run startup        # only the launch images
npm run newspaper      # the flat portrait front page in brand/newspaper.webp
```

`npm run artwork` starts its own dev server and needs Playwright's headless Chromium or Chrome (set `CHROME_BIN` to point elsewhere). The launch images need Python with Pillow.

- **Logo** (`public/assets/ui/logo.svg`): a crumpled ball at the end of a dotted arc, coming down between two juice boxes, beside letters folded from one strip as in Whoosh. The ball is the one in Crumple Zone's logo. `brand/make.mjs` draws it.
- **Icons** (`public/assets/ui/`): the same ball and juice boxes, with fewer lines, on lunch-tray red, from `brand/icon.svg`. They are square and full-bleed, because iOS and Android cut their own corners.
- **Loading screen** (`brand/splash.svg`): the logo with the tagline as outlines, because it shows before the font has loaded. The build puts it into `index.html`, where a script lights up the dots behind the ball as the game arrives. `brand/splash.webp` is the same thing as pixels, for the launch images.
- **Social card** (`public/assets/img/og-image.jpg`): Monday's last table, with a ball on its way between the juice boxes, from the running game. The script decides when time passes, so it comes out the same every time. The flick and the camera are set in part 3 of `scripts/artwork.mjs`.
- **iOS launch images** (`public/assets/startup/`): the loading screen before any dots light up, on the same red. They aren't committed; the workflow makes them before each build. The matching `<link>` tags are in `index.html`, so add new devices to both.

The logo and tagline are the same width and dead centre in the launch images and `#splash`, so launching runs straight into loading. That width is in `index.html` and `scripts/startup-images.py`.

## Colours

| | |
| --- | --- |
| Lunch-tray red (page, launch and theme colour) | `#b23a2e` |
| Cream (lettering) | `#fff8e8` |
| Orange (main button, choices) | `#ffb95e` |
| Dark blue (panels) | `#182c3c`, 88% |

The canteen's colours are at the top of `src/game/Shapes.ts`, and the papers' are in `src/game/Papers.ts`.

The newspaper command uses the same Chrome setup as artwork. It renders the game’s newspaper canvas directly to a 1050 × 1485 WebP. Copy the result to `source/img/games/flick/newspaper.webp` in games.trovster.com to update the gallery.
