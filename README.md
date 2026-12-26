# Battle City — Tank Defense

A browser tribute to the classic Nintendo tank game, built with Muse as a
coding test project. Defend the eagle base at the bottom of the map, blast
through brick, and clear three stages of enemy tanks.

Everything is drawn and synthesized in code — no copied sprites, sounds, or
other assets from the original game.

## Play the HTML version

No build step and no dependencies. Either:

- Open `index.html` directly in a browser, or
- Serve the folder (needed for the offline/Home Screen features):

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

### Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Drive | Arrow keys or WASD | On-screen D-pad |
| Fire | Space or J | FIRE button |
| Pause | P or Esc | Pause button |
| Start / restart | Enter or Space | Start button |

### Rules, like the original

- Destroy every enemy tank in the stage (10, then 12, then 14).
- If the eagle base is hit, or you lose all 3 lives, the battle is over.
- **Brick** can be shot through. **Steel** cannot.
- **Water** blocks tanks but not bullets. **Forest** hides tanks.
- Enemy types: basic (100 pts), fast (200), power/fast-firing (300),
  and armored (400, takes 3 hits and changes color as it weakens).
- You respawn with a short shield; stage-clear bonuses are 500/1000/1500.

## Play on iPhone without the App Store

1. **Home Screen web app (easiest):** serve or host this folder, open it in
   Safari on the iPhone, tap Share → **Add to Home Screen**. It launches
   full-screen with its own icon and works offline (see
   `manifest.webmanifest` and `service-worker.js`).
2. **Native app via Xcode (planned next step):** wrap this same HTML game in
   a small iOS app (e.g. a SwiftUI app with a `WKWebView`, or Capacitor), or
   rewrite the renderer natively. With a free Apple ID, Xcode can install it
   directly on your own iPhone — no App Store needed — but the free signing
   profile expires after 7 days and the app must be reinstalled. The paid
   Apple Developer Program ($99/year) removes that limit and adds TestFlight.

## Test

```sh
node --test
```

The level maps and terrain rules are exported from `game.js`
(`LEVELS`, `parseLevel`, `isTankSolid`, `isBulletBlocking`) so they can be
tested without a browser.

## Files

- `index.html` — page structure and HUD
- `styles.css` — arcade-cabinet styling, touch controls, safe-area layout
- `game.js` — maps, game rules, enemy AI, canvas rendering, synthesized sound
- `game.test.js` — Node tests for maps and terrain rules
- `manifest.webmanifest`, `service-worker.js`, `icons/` — installable/offline
  Home Screen web app support (regenerate the PNG icons any time with
  `python3 tools/generate_icons.py`, requires Pillow)

## Roadmap

- [x] HTML version: 3 stages, enemy AI, touch + keyboard, sound, high score
- [ ] Verify gameplay feel, tune speed/difficulty
- [ ] Power-ups (star, helmet, grenade, shovel, clock) and more stages
- [ ] Two-player mode
- [ ] iOS app built and installed locally from a Mac with Xcode
