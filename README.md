# Ludu Club

Ludu Club is a web game for private online rooms of 2–4 players or local pass-and-play for 2–4 players built with React, TypeScript, and Vite. Invite a friend or share a phone, tap your die, and move one of your four pieces (*guti*) directly on the board. Magma (red) plays first, followed clockwise by Canopy (green), Volt (yellow) and Monsoon (blue).

## Run locally

Use Node.js 22.13 or newer with npm. From the project root, run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. To play on a phone, run `npm run dev -- --host 0.0.0.0` and open Vite’s **Network** URL on the phone while connected to the same trusted Wi-Fi network. Open the same Network URL on each phone.

## Install and play offline

Run `npm run build`, then `npm start` and open the printed port on localhost. The service worker is enabled in production builds only. On a phone, open the deployed HTTPS site. An ordinary HTTP LAN address can run the game but does not provide the secure context required for offline installation.

1. Open the main menu while connected and wait for **Ready for offline play**. The app caches its interface, game logic, icons and sound effects. It excludes account, leaderboard and room API responses.
2. Select **Install app** when offered. On Android, try the browser menu. On iPhone or iPad, use Safari → Share → Add to Home Screen.
3. Disconnect and reopen the game. **Play vs Computer** and **Pass & play** work offline, including Quick mode and local saves. Private rooms, accounts and online stats require a connection. Clearing browser storage can remove offline files and saves.
4. Use the expand icon on the menu or game header for fullscreen where supported. Turn **Haptics** on in the menu for vibration on rolls, landings, captures and wins. This device preference starts off and is independent of sound. Unsupported controls are hidden.
5. After deployment, use **Update available · Reload** on the menu when a new version is ready, or close all game windows and open again. The app does not force a reload during play.

## Accounts and match history

Use **Profile / Sign in** on the main menu to create a username and password, choose a public nickname and avatar, or sign in. Guests can still play. Keep your password in a password manager. This version has no email or password recovery. The server uses scrypt password hashes and 14-day HttpOnly sessions. Sign out on shared devices.

Sign in **before** creating or joining a room. Leave the nickname blank to use your profile. Editing a lobby nickname only changes that room. Each account gets one seat per room. To resume a seat, use the same browser and account. A guest seat stays a guest for that room.

- **My profile** shows completed online games, wins, win rate, ranked game count and paginated history. A Team Up win counts for both teammates. Each rematch counts separately. Old rooms have no retroactive results.
- **Leaderboard** lists the top 50 by wins, breaking ties by fewer games. Select All, Classic, Quick or Team Up. The server records a ranked game only if every seat belongs to a signed-in player. Games including a guest or computer count toward personal stats only. A disconnected player keeps their original seat.
- **Games on this device** lists the 50 most recent solo and pass-and-play results. Anyone using that browser profile can see them. Clearing site data removes them.

## Match modes and custom rules

Choose **Classic** or **Quick** in pass-and-play, Play vs Computer, or when creating a room. Team Up is a separate four-seat online mode. Classic keeps the original rules unless you change them. Each local rule combination has a separate save.

- **Quick** starts one guti per player on its starting square. The first guti to finish by exact count wins the match immediately. The other three can enter on sixes.
- **Protect same-color stacks** prevents opponents from landing on a pair or larger group of the same color outside safe squares. You can pass a stack. Safe squares still allow everyone to share.
- **Capture before entering home** locks your home lane until your first capture. All four guti then have access. In Team Up, one capture unlocks both teammates. A locked guti continues around the outer track and must reach the lane entrance again.

The host chooses the rules before creating the room. Everyone can see them in the lobby and match. Rematches retain the rules and reset capture progress.

## Play with 2–4 friends in a room

All players open the same game URL and select **Play with friends**. Enter a nickname or use the assigned color name. The host chooses **Create room** and shares the six-character room code. Friends choose **Join room** and enter the code. In the lobby, select **Edit nickname & avatar** to personalize your seat. Pick a free color, or select **Swap** on an occupied color. The other player can accept by selecting your color. Only the host can remove guests before play starts. Removal frees the seat and does not ban the guest from joining again. The host can start once two seats are filled, or wait for a third and fourth player. Starting locks the roster. Classic turns go clockwise from Magma to Canopy, Volt, Monsoon and back to Magma, skipping empty corners and finished players. Roll on your own turn and tap a highlighted guti. The server chooses the die result, validates moves, and saves each accepted change. The **Live** indicator means WebSocket updates are connected. **Polling** means the game is checking for changes over HTTP while it connects.

Before starting, the host can use **Add computer** to fill open seats. Choose Easy, Medium or Hard for each bot. Bots can be removed and accept color swaps automatically. Only humans vote for rematches.

Your own yard appears at the bottom right. Tap an emoji to react for three seconds. Each turn has 30 seconds for both rolling and moving. Bonus turns get a new clock. When time expires the server rolls if needed and uses Medium AI to choose a legal move. After 30 seconds without contact, further turns for an offline seat run at bot speed until that player reconnects. The server schedules turns while anyone is connected. With polling, the first request after expiry triggers the check. A fully unattended room pauses until someone returns.

Refresh the tab to resume your seat. From a new tab in the same browser profile, use **Join room** with the original code to rejoin. The private seat credential stays in that browser. An inactive connection shows as offline after about 18 seconds. Disconnected players keep their seats and the clock continues. On the results screen, each player can vote for a rematch or withdraw their vote. The next match starts when everyone agrees. **Main menu** returns to the game mode selection.

## Pass & play

Select **Pass & play** and choose 2, 3 or 4 players. Share the device in turn. Each player count saves a separate match. Choosing the same count resumes it, and **Restart match** starts a fresh game for that group size.

## Play vs Computer

Choose **Play vs Computer** from the main menu. Choose 2 players for one opposite-color bot or 4 players for three bots. Pick your color and select a difficulty to play. Your yard and die always appear at the bottom right. Magma opens when present, otherwise Canopy opens. Bots roll and move automatically in clockwise order. Easy picks a random legal piece. Medium weighs captures, safe squares, deployment and finishing. Hard also evaluates the best reply for each possible next roll. Each player count, color, rule set and difficulty combination saves its own match in your browser separately from pass-and-play. Reopen a difficulty to continue or use **Restart match** to begin again.

## Team Up (2v2)

Select **Team Up** before creating an online room. Magma and Volt play against Canopy and Monsoon. Lobby color changes determine the teams. The host can start when all four seats are filled. Turns alternate between teams clockwise, starting with Magma, Canopy, Volt, then Monsoon. Teammates can share squares safely.

After bringing all four of your pieces home, use your rolls to move your teammate’s pieces. The first team to bring all eight pieces home wins. A unanimous rematch keeps the same teams.

## How to play Classic

1. Tap the die beside your name when it says **Tap to roll**. A six lets you bring a guti out of the yard onto its starting square or move one already on the board.
2. A single legal guti moves automatically. When you have a choice, tap a highlighted guti. It hops along the track by the rolled count. The game skips the move if every piece is blocked by the entry or exact-finish rules.
3. Land on an opponent to send every opposing guti on that square back to the yard. Starred squares protect their occupants. Pieces can share a square and pass each other.
4. Roll again after a six, capture, or exact finish. Bonuses on the same move give one extra roll. A third consecutive six ends the turn without moving a piece. The first two moves stand. Each player’s die shows their most recent roll.
5. Follow your colored home lane and reach the center by exact count. A finished guti stays in its matching center triangle. Bring all four home first to win. Finished players keep watching while the other players compete for the remaining places. The last player automatically takes the final place. Online players can vote for a rematch after the final results appear.

Open **Game rules** during a match for a reminder. In local play, **Restart match** asks for confirmation before starting over. The game respects the device’s reduced-motion preference for rolls and moves.

## Saved matches

For pass-and-play, the browser saves piece positions, the current player, and the dice in `localStorage` under `ludu-club-match-v1`. Refreshing after a roll restores the pending choice of guti. To resume later, open the same site address in the same browser profile. Clearing site data removes the saved match.

## Test and build

| Command | What it does |
| --- | --- |
| `npm test` | Runs the game-rule and room integration tests with Node’s built-in test runner. |
| `npm run build` | Type-checks the app and builds production files into `dist/`. |
| `npx vite preview` | Serves the production build locally after a successful build. |

The tests cover Quick wins, protected stacks, capture locks, custom rooms with computer seats, entering the board, turn ownership, captures, safe squares, exact finishes, victory, and each player’s last roll. The integration test plays a full match through the HTTP API with two, three, and four separate seats, including reconnection and duplicate-request checks.

## Real-time multiplayer

Clients subscribe to `/api/live` on the game origin. The browser uses WSS over HTTPS. Each connection sends its seat credential in the first frame. The server checks the seat and any linked account before sending a player-specific snapshot. Room actions still use versioned HTTP requests. Reconnection retrieves the latest state without replaying a roll or move.

An active room shares a refresh timer. Moves, lobby changes, votes and reactions trigger updates, and the server schedules the next bot turn, turn timeout or reaction expiry. Idle connections receive a refresh at least every six seconds under normal conditions. The visible countdown runs locally.

If the socket fails, the client polls every 1.1 seconds in the foreground or 4 seconds in the background. Socket retries back off to about 30 seconds. Returning to the tab or reconnecting to the network triggers another attempt.

Use a single Node instance for immediate fan-out. If deploying behind a reverse proxy, forward WebSocket upgrades at `/api/live` and preserve the public Host and Origin. Separate instances share database state but do not share a push channel. Changes from another instance can take until the next refresh to appear.

To verify, open one room in two browser profiles. Check that both show Live, then block WebSockets in one client and confirm the match continues through polling. Restore connectivity and check the seat and pending die. Run `npm test` for automated socket and room coverage.

## Host the online game

Use a Node web service such as Render for the app and Supabase Postgres for multiplayer data. Build with `npm ci && npm run build` and start with `npm start`. The web service listens on `PORT` (default 3000). GitHub auto-deploys can update the game at the same URL while Supabase keeps the rooms and pending moves.

### Upgrade an existing Render deployment

Before deploying Phase 11, run the full [schema.sql](supabase/schema.sql) in the existing Supabase project's SQL Editor. It adds `ludu.players`, `ludu.sessions` and `ludu.results` and keeps existing rooms. Use the same database role as the original schema. No new environment variables are needed. Accounts use the game's own login service backed by Postgres. Supabase Auth is not required. Deploy the frontend and server together, then test registration and a completed Quick room with two separate browser profiles. Use HTTPS for the live site.

### Connect Supabase

1. Run [the schema](supabase/schema.sql) in your Supabase project's SQL Editor. It creates the private `ludu` schema. Keep this schema outside the exposed Data API schemas.
2. In **Connect**, copy the Postgres **Session pooler** URI. Supply the database password, URL-encoding special characters. Set the URI as the Node web service’s secret environment variable `DATABASE_URL`. The server verifies TLS certificates. If your endpoint requires a private CA, supply its PEM file through Node’s `NODE_EXTRA_CA_CERTS`. [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. Restart the service. Create a room and join from a second browser to verify the connection. The server persists room codes, nicknames, seats, presence, dice, and match state. The existing seven-day inactive-room cleanup still applies. Browser seat credentials and same-device matches stay local.

Local development uses SQLite at `.ludu/rooms.sqlite` when `DATABASE_URL` is unset. To transfer previous rooms, pause writes on the old game server, set `DATABASE_URL` in the environment on the machine holding the SQLite file, and run `npm run db:import` after applying the schema. Set `ROOM_DB` if the source file is elsewhere. The importer preserves all match and seat records, skips identical rooms, and rolls back the batch on a conflicting room code. Presence refreshes when each player reconnects. Browser seat credentials are scoped to the original site address, so keep that address for existing players to resume their seats.

## Project structure

| File | Responsibility |
| --- | --- |
| [index.html](index.html) | HTML entry point that loads the game. |
| [main.tsx](main.tsx) | React board, dice trays, input handling, animations, and saved-match loading and saving. |
| [rules.ts](rules.ts) | Match state and turn logic, including legal destinations, captures, and the win condition. |
| [rules.test.ts](rules.test.ts) | Automated tests for the rules engine. |
| [online.tsx](online.tsx) | Create/join screens, seat recovery, and room synchronization. |
| [server/rooms.mjs](server/rooms.mjs) | Room API, seat authorization, version checks, and room persistence. |
| [server/start.mjs](server/start.mjs) | Production HTTP server for the game and room API. |
| [server/rooms.test.mjs](server/rooms.test.mjs) | Multi-client integration test for a full online match. |
| [vite.config.mjs](vite.config.mjs) | Mounts the room API in development and preview. |
| [style.css](style.css) | Responsive board layout, player colors, pieces, dice, and controls. |
| [package.json](package.json) and [package-lock.json](package-lock.json) | npm scripts, dependencies, and locked versions for reproducible installs. |
| [tsconfig.json](tsconfig.json) | TypeScript settings for the app and rules engine. |

## Sound effects

Use the speaker button next to Game rules or on the results screen. Sound starts after a browser interaction. Muting is saved on this device across game modes.

The bundled sound effects in `public/sounds` come from [game-sound-effects 0.2.6](https://www.npmjs.com/package/game-sound-effects/v/0.2.6) under CC0. Kenney supplied dice-shake-1 and dice-throw-3 (mixed for the roll), click1 and confirmation_001. The OpenGameArt collection supplied pop-2, chime-2 and applause-1.
