# Ludu Club

Ludu Club is a two-player, pass-and-play web game built with React, TypeScript, and Vite. Share a phone or computer, tap your die, and move one of your four numbered pieces (*guti*) directly on the board. Coral plays first, followed by Ocean.

## Run locally

Use Node.js 22.12 or newer with npm. From the project root, run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. To play on a phone, run `npm run dev -- --host 0.0.0.0` and open Vite’s **Network** URL on the phone while connected to the same trusted Wi-Fi network. Both players take turns on that phone. Private rooms for matches across separate devices are a future milestone.

## How to play

1. Tap the die beside your name when it says **Tap to roll**. A six lets you bring a guti out of the yard onto its starting square or move one already on the board.
2. Tap a highlighted guti. It hops along the track by the rolled count. The game skips the move if every piece is blocked by the entry or exact-finish rules.
3. Land on an opponent to send every opposing guti on that square back to the yard. Starred squares protect their occupants. Pieces can share a square and pass each other.
4. Roll again after every six. On other rolls, pass the device to the next player. Each player’s die shows their most recent roll.
5. Follow your colored home lane and reach the center by exact count. A finished guti appears in its yard with a check mark. Bring all four home to win, then select **Play again** for a rematch.

Open **Game rules** during a match for a reminder. **Restart match** asks for confirmation before starting over. The game respects the device’s reduced-motion preference for rolls and moves.

## Saved matches

The browser saves piece positions, the current player, and the dice in `localStorage` under `ludu-club-match-v1`. Refreshing after a roll restores the pending choice of guti. To resume later, open the same site address in the same browser profile. Clearing site data removes the saved match.

## Test and build

| Command | What it does |
| --- | --- |
| `npm test` | Runs the game-rule tests with Node’s built-in test runner. |
| `npm run build` | Type-checks the app and builds production files into `dist/`. |
| `npx vite preview` | Serves the production build locally after a successful build. |

The tests cover entering the board, turn ownership, captures, safe squares, exact finishes, victory, and each player’s last roll. To deploy, publish the contents of `dist/` to a static web host. Match state stays in each browser.

## Project structure

| File | Responsibility |
| --- | --- |
| [index.html](index.html) | HTML entry point that loads the game. |
| [main.tsx](main.tsx) | React board, dice trays, input handling, animations, and saved-match loading and saving. |
| [rules.ts](rules.ts) | Match state and turn logic, including legal destinations, captures, and the win condition. |
| [rules.test.ts](rules.test.ts) | Automated tests for the rules engine. |
| [style.css](style.css) | Responsive board layout, player colors, pieces, dice, and controls. |
| [package.json](package.json) and [package-lock.json](package-lock.json) | npm scripts, dependencies, and locked versions for reproducible installs. |
| [tsconfig.json](tsconfig.json) | TypeScript settings for the app and rules engine. |
