# Ludu Club

Ludu Club is a two-player web game for private online rooms or local pass-and-play built with React, TypeScript, and Vite. Invite a friend or share a phone, tap your die, and move one of your four numbered pieces (*guti*) directly on the board. Coral plays first, followed by Ocean.

## Run locally

Use Node.js 22.13 or newer with npm. From the project root, run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. To play on a phone, run `npm run dev -- --host 0.0.0.0` and open Vite’s **Network** URL on the phone while connected to the same trusted Wi-Fi network. Open the Network URL on the host phone before creating a room so the invite link includes the computer’s network address.

## Play on two devices

Select **Create online room** on the game screen. The host takes Coral. Copy the invite link and send it to a friend, who selects **Join room** to take Ocean. The board opens on both devices as soon as both seats are filled. Roll on your own turn and tap a highlighted guti. The server chooses the die result, validates moves, and saves each accepted change. Clients check for updates roughly twice per second.

Reopen the same invite link in the same browser profile to reclaim your seat, including a pending roll. The private seat credential stays in that browser. After a win, Coral can start a rematch. **Back to local game** returns to the separate pass-and-play match.

## How to play

1. Tap the die beside your name when it says **Tap to roll**. A six lets you bring a guti out of the yard onto its starting square or move one already on the board.
2. Tap a highlighted guti. It hops along the track by the rolled count. The game skips the move if every piece is blocked by the entry or exact-finish rules.
3. Land on an opponent to send every opposing guti on that square back to the yard. Starred squares protect their occupants. Pieces can share a square and pass each other.
4. Roll again after every six. On other rolls, the turn passes to the other player. Each player’s die shows their most recent roll.
5. Follow your colored home lane and reach the center by exact count. A finished guti appears in its yard with a check mark. Bring all four home to win, then select **Play again** for a rematch.

Open **Game rules** during a match for a reminder. In local play, **Restart match** asks for confirmation before starting over. The game respects the device’s reduced-motion preference for rolls and moves.

## Saved matches

For pass-and-play, the browser saves piece positions, the current player, and the dice in `localStorage` under `ludu-club-match-v1`. Refreshing after a roll restores the pending choice of guti. To resume later, open the same site address in the same browser profile. Clearing site data removes the saved match.

## Test and build

| Command | What it does |
| --- | --- |
| `npm test` | Runs the game-rule and room integration tests with Node’s built-in test runner. |
| `npm run build` | Type-checks the app and builds production files into `dist/`. |
| `npx vite preview` | Serves the production build locally after a successful build. |

The tests cover entering the board, turn ownership, captures, safe squares, exact finishes, victory, and each player’s last roll. The integration test plays a full match through the HTTP API with two separate seats, including reconnection and duplicate-request checks.

## Host the online game

Use a Node host with a persistent writable disk. Run `npm ci && npm run build` at build time and `npm start` as the service command. The server serves the built game and room API together. It listens on `PORT` (default 3000). Set `ROOM_DB` to a SQLite file on the persistent disk, or use the default `.ludu/rooms.sqlite`. Expose the service over HTTPS and create invitations from that public address for friends on different networks. Old rooms are cleaned up when another room is created after seven days of inactivity.

## Project structure

| File | Responsibility |
| --- | --- |
| [index.html](index.html) | HTML entry point that loads the game. |
| [main.tsx](main.tsx) | React board, dice trays, input handling, animations, and saved-match loading and saving. |
| [rules.ts](rules.ts) | Match state and turn logic, including legal destinations, captures, and the win condition. |
| [rules.test.ts](rules.test.ts) | Automated tests for the rules engine. |
| [online.tsx](online.tsx) | Create/join screens, seat recovery, and room synchronization. |
| [server/rooms.mjs](server/rooms.mjs) | Room API, seat authorization, version checks, and SQLite persistence. |
| [server/start.mjs](server/start.mjs) | Production HTTP server for the game and room API. |
| [server/rooms.test.mjs](server/rooms.test.mjs) | Multi-client integration test for a full online match. |
| [vite.config.mjs](vite.config.mjs) | Mounts the room API in development and preview. |
| [style.css](style.css) | Responsive board layout, player colors, pieces, dice, and controls. |
| [package.json](package.json) and [package-lock.json](package-lock.json) | npm scripts, dependencies, and locked versions for reproducible installs. |
| [tsconfig.json](tsconfig.json) | TypeScript settings for the app and rules engine. |
