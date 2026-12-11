# 🎲 Game Portal

A small collection of simple web games, mostly **shared boards for playing at the table with pen and paper**. Everything is static HTML, CSS and JavaScript: no build step, no backend. It's served with GitHub Pages.

**Play:** https://juanirm.github.io/game-portal/

## Games

| Game | Tags | What it is |
| --- | --- | --- |
| 🔤 [Letter Grid](games/letter-grid/) | party, words, speed, pen & paper | Find words by chaining neighbouring letter dice. English, Spanish, German and French dice. |
| 🔢 [Number Grid](games/number-grid/) | party, math, speed, pen & paper | Chain neighbouring 0–9 dice into true equations with + − × ÷. |
| 🎛️ [Beat Pads](games/beat-pads/) | party, music, no timer | DJ soundboard: 16 synthesized pads, a chromatic piano octave and 4 pads for sounds you record (up to 5 s, kept in the browser), each with its own effects (pitch, level, pan, drive, reverb, echo, reverse). Loop recorder with up to 8 channels (mute, 1/2/4 bars each, one lane each), master filter and echo. No sample files: every sound is made with the Web Audio API. |

Each game has a **How to play** button, both on the portal and inside the game.

## Features

- Available in English (default), Spanish, German and French, with a language selector on every page (`?lang=es` links work too).
- Search by name, description or tag, and filter by tag (`?q=` and `?tag=` links work).
- Big, readable board with a fullscreen mode for a TV or laptop.
- Board stays hidden until **Start**, then a timer runs and beeps at the end.
- **Copy board link** shares the exact same board, so remote players can play over a call.
- Optional online play: type words/equations to check them against the board and keep score.

## Adding a game

1. Create a folder `games/<your-game-id>/` with an `index.html` (the game) and a `rules.html` (an HTML fragment with the instructions; no `<html>` or `<body>`). Add `rules.es.html`, `rules.de.html` and `rules.fr.html` for translations; English is shown when one is missing.
2. Add an entry to [`games.json`](games.json):

   ```json
   {
     "id": "your-game-id",
     "name": "Your Game",
     "emoji": "🃏",
     "description": "One or two sentences shown on the card and used by search.",
     "path": "games/your-game-id/",
     "rules": "games/your-game-id/rules.html",
     "tags": ["party", "cards"],
     "players": "2–6",
     "minutes": "10",
     "added": "2026-12-07"
   }
   ```

   New tags show up as filters automatically. `name` and `description` can be a plain string or one per language (`{"en": "...", "es": "...", "de": "...", "fr": "..."}`); English is used when a language is missing.
3. **Dice-grid games** can reuse the shared engine in [`shared/board.js`](shared/board.js) (board, timer, share link, fullscreen, rules dialog and answer checking). See [`games/number-grid/game.js`](games/number-grid/game.js) for a compact example: you provide `roll()` to generate the dice and `check()` to validate an answer.

## Translations

Interface text lives in [`shared/i18n.js`](shared/i18n.js). To add a language, add it to `LANGS` and add a block of strings; any missing string falls back to English.

Games with a lot of text can keep their strings in their own folder and merge them in with `I18N.add({ en: {...}, es: {...} })`, still using a per-game key prefix (see [`games/number-dungeon/strings.js`](games/number-dungeon/strings.js)).

## Running locally

The portal loads `games.json` with `fetch`, so open it through a local server rather than as a file:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```
