# One Night Ultimate Werewolf

[简体中文](./README.md) · **English**

An H5 project built from scratch: first make the rules core and player views solid, then connect the UI, and finally move toward online multiplayer.

> Current stage: Step 3 (second-half UI for Player 1) is complete: a single-player 3-player game can now be played end to end, from Start to Result and Play Again.

## Current Rules (First Version)

- **Players and controls**: Fixed 3-player game. Seat 1 is the human player; Seats 2 and 3 are computer-controlled (random votes).
- **Role card pool**: 6 cards = 2 Werewolves + 4 Villagers. After shuffling, each of the 3 players gets 1 card, and deck slots A/B/C each get 1 card.
- **At least one Werewolf in play**: If both Werewolves land in A/B/C, the entire deck is reshuffled.
- **Flow**: View Role → Night → Day → Voting → Result.
- **Night**: Steps are generated in the order defined by roles, not by seat order. The first version only has a Werewolf step: all Werewolves simultaneously see the seat numbers of the other Werewolves; a lone Werewolf sees "no other Werewolf teammates" (cannot inspect the deck yet). Villagers have no night action. The page advances automatically on a per-role countdown.
- **Day speech**: When Day begins, the game randomly picks a starting seat and a direction (clockwise or counterclockwise); the UI shows "Seat X starts speaking clockwise/counterclockwise" along with the full speaking order.
- **Voting**: One vote per player; no self-votes, no abstentions, no changing votes. Computer players vote randomly among legal candidates only, and their choices are revealed only at the result.
- **Result**: If the highest-voted player is a Werewolf → Village wins; if the highest-voted player is a Villager or there is a tie → Werewolves win. At the result, all ballots, every player's role, and the A/B/C deck cards are revealed.

## Tech Stack

- [Vite 8](https://vite.dev/): dev server and build
- [TypeScript 7](https://www.typescriptlang.org/): typed JavaScript
- Vanilla HTML / CSS: mobile-first game UI (HTML string rendering + CSS)
- Node.js built-in test runner: runs `.test.ts` files directly

Keeping things lightweight with no UI framework for now.

## Quick Start

Requirements: Node.js >= 22.18.0 and npm (tests run TypeScript directly, so Node.js must support type stripping by default).

```bash
npm install
npm run dev
```

Open the address printed in the terminal (default: <http://localhost:5173>). In the browser, press `F12` and switch to a mobile device view to preview the mobile layout.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server (hot reload on save) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run typecheck` | TypeScript type-check only (includes test files) |
| `npm test` | Run automated tests for the rules core, session controller, and UI rendering |

## Rules Core

`src/game/` is a pure TypeScript rules layer with no dependency on the page, DOM, or network:

```text
src/game/
├─ roles.ts        # Role definitions, teams, and the 6-card role pool
├─ random.ts       # Injectable random source, seeded RNG, shuffle
├─ deal.ts         # Deal to 3 players and A/B/C deck slots; reshuffle if no Werewolf is in play
├─ day.ts          # Randomize the day speech starting seat, direction, and seat order
├─ night.ts        # Build and sort night steps from role definitions
├─ voting.ts       # Legal candidates, tally, and winner determination
├─ errors.ts       # Rule errors with error codes
├─ state.ts        # Seats, players, phases, full game state, and query helpers
├─ engine.ts       # State machine: Start → View Role → Night → Day → Voting → Result
├─ view.ts         # Filter what a single player is allowed to see from the full game
├─ index.ts        # Public exports
└─ __tests__/      # Node.js automated tests (deal, night, voting, views, full flow)
```

Key design:

- **Full truth and player views are separate**: `GameState` holds the full deck, the cards held by players, the A/B/C deck slots, computer ballots, and the final result; `getPlayerView(state, seat)` returns only a new object that player is allowed to know. Before the result, it contains no other players' roles, card IDs, deck contents, internal night-step fields, or specific computer votes.
- **Roles belong to cards**: Card identities are fixed; players are just seats holding cards. Adding swap-style roles later won't require rewriting the deal logic.
- **Reproducible**: `createSeededRng(seed)` can be injected for shuffling and computer voting; each call to `createGame(rng)` reshuffles, directly supporting "Play Again".

## UI Layer (Steps 2 & 3)

The full game UI is wired to the rules core. The entry point is `src/main.ts`, which renders six screens based on `view.phase`: Start, View Role, Night, Daybreak, Voting, and Result.

```text
src/app/                        # App layer: holds the full game, exposes only player views to the UI
├─ nightClock.ts                # Night step durations, deadlines, elapsed-time catch-up (pure logic)
├─ session.ts                   # Session controller: GameState + Rng + flow actions and countdown scheduling
├─ index.ts
└─ __tests__/

src/ui/                         # Render layer: receives only SessionSnapshot, renders HTML strings
├─ layout.ts                    # Screen shell and footer
├─ rolePresentation.ts          # Role copy and replaceable artUrl (currently null → text placeholder)
├─ roleCard.ts                  # Role card: shows an image if artUrl is set, otherwise "role name + skill text"
├─ renderApp.ts                 # Routing, Start, View Role, Night, Daybreak (with speech order), and countdown formatting
├─ renderDeck.ts                # Deck A/B/C: hidden cards during play, revealed in the same card style at Result
├─ renderVoting.ts              # Voting: progress, candidate seats, hidden deck cards, selection state, confirm button
├─ renderResult.ts              # Result: personal outcome by viewer role, roles and votes, ballot details, deck cards
├─ updateNightTimer.ts          # Updates only the countdown area every 100ms without re-rendering the page
├─ html.ts
└─ __tests__/
```

Key design:

- **The UI only reads player views**: `GameSession.getScreen()` returns `getPlayerView(state, 1)` and the public countdown; the full `GameState`, card IDs, deck cards, and other players' roles are never handed to the renderer.
- **Night advances automatically by countdown**: `src/app` sets a deadline for each night step and calls `advanceNight` automatically when it expires. There is no "Continue" button, so players cannot leak their identity by tapping. The Werewolf step is 8 seconds in the first version (override with `nightDurations` when creating the session).
- **Catch-up after backgrounding**: Timers can be throttled in the background on mobile; when the page becomes visible again, `syncNightClock()` uses elapsed time to jump directly to the correct step or Daybreak.
- **Testable timing**: Clock and scheduler are injected via `Clock`; tests use a fake clock to verify deadline advancement, sequential multi-step countdowns, timer cleanup on restart, and background catch-up.
- **Voting does not leak choices**: When voting begins, computer players finish their random votes among legal candidates using the existing engine function; the UI only shows "2 / 3 voted" and never reveals anyone's choice. The player selects a candidate and then presses "Confirm Vote"; the result appears immediately and votes cannot be changed.
- **Deck display**: Daybreak and Voting show the three hidden deck cards A/B/C in the same card style as player seats (without revealing their contents); Result reveals them in the same card style.
- **Full reveal from the viewer's perspective**: Result checks whether the viewer's own team won: a win shows a green victory banner with "Victory" plus "Werewolves Win / Village Wins"; a loss shows a cool-toned banner with "Defeat" plus the objective result. Below it are the reason, every seat's role and votes received (top-voted seats marked), ballot details sorted by seat number, and the A/B/C deck cards. "Play Again" reshuffles and returns to View Role.
- **Replaceable art**: Role cards currently use text placeholders for Werewolf / Villager. When art is ready, put images under `public/` and set `artUrl` in `rolePresentation.ts`; no rendering logic changes are needed.

## Project Structure

```text
one-night-ultimate-werewolf/
├─ public/
│  └─ favicon.svg            # Site icon
├─ src/
│  ├─ game/                  # Rules core, player views, and tests
│  ├─ app/                   # Session controller and night countdown
│  ├─ ui/                    # Role copy, role card, and page rendering
│  ├─ main.ts                # H5 entry: mount session, render UI, bind events
│  └─ style.css              # Mobile-first UI styles
├─ index.html                # Page shell and night sky background
├─ package.json              # Project info and scripts
├─ package-lock.json         # Locked dependency versions (committed to Git)
├─ README.md                 # Chinese README
├─ README.en.md              # English README
└─ tsconfig.json             # TypeScript configuration
```

## Versioning

- The main branch is `main`; branch protection requires changes to be merged via PR and prevents bypassing it. As a solo maintainer, you self-review and merge your own PRs.
- `node_modules/` and `dist/` are local generated content, ignored by `.gitignore` and not committed.
- Commit `package.json` and `package-lock.json` together to keep dependency versions reproducible.
- Keep commit messages short and clear, e.g. `feat: add player cards`, `docs: update rules`, `fix: fix voting bug`.

## Next Steps

- [x] Step 1: Game engine core and Player 1's view
- [x] Step 2: First-half UI for Player 1 (Start → View Role → Night with auto countdown → Daybreak)
- [x] Step 3: Second-half UI (voting, computer votes, result, play again)
- [ ] Later: local server, join by QR code, multi-phone sync, more roles
