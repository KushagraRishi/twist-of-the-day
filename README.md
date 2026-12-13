# Twist of the Day

A bite-sized daily cube puzzle for Reddit, built on Devvit Web. The cube is a 2x2 pocket cube, and you turn it by swiping.

Every day a new post shows a scrambled cube that is **exactly N turns from solved**. Find those N turns. Monday starts at 3, the week climbs, and Sunday is the 6-turn boss. A puzzle takes one to five minutes.

## How to play

1. Open today's post and tap **Play**.
2. Swipe the cube: push any sticker and its row or column turns. There are no buttons to learn. The first time you play, a ghost finger shows the first turn.
3. The small cube in the corner always shows the far side; tap it to flip the big one. Kip, the mascot, smiles when a turn brought the cube closer and worries when it took it further.
4. Solve it in par for ★★★. Within 2 of par is ★★. Any solve is ★.
5. Stuck? **Hint** makes the ghost finger show one turn that is on a perfect path. Hints cap you at ★★ and keep you off the leaderboard.
6. When you finish you see how everyone else did today: the spread of turn counts, how many found a perfect solve, and which layer most people turned first.
7. **Share in comments** posts a spoiler-free result under the post's pinned scores comment. It shows which faces you turned, never which way.
8. **Craft a twist**: scramble a solved cube yourself (up to 9 turns) and post it for the community. The game measures the true distance, so wasted turns do not count, and a twist must be at least 3 turns from solved.

Turning the same layer twice in a row counts as one half turn, the standard "half-turn metric", so par is fair. Solved means every side is one colour; it does not matter which colour ends up on top.

## How it works

- **Optimal solver** (`src/shared/solver.ts`). A table of every position within 5 turns of solved (12,224 positions, built by breadth-first search) plus IDA* search that uses the table as an exact-or-lower-bound heuristic. On a 2x2 it only needs to turn three layers (U, R, F), because turning a layer equals turning the opposite one and then the whole cube. It finds every optimal solution in milliseconds, in the browser or on the server.
- **Proven daily puzzles** (`src/shared/daily.ts`). The UTC date seeds a scramble. The solver then checks that the scramble really is exactly par turns away, and retries if it is shorter. On harder days it prefers puzzles with few perfect solutions. Every server and client builds the same cube for the same day.
- **Fair scoring** (`src/shared/score.ts`, `src/server/logic.ts`). The server replays the submitted turns on its own copy of the cube and scores what actually happened. Only a player's first finish counts toward crowd stats, the leaderboard and the streak.
- **Cube engine** (`src/shared/cube.ts`). The 18 layer moves of the 2x2 are generated from 3D geometry, not hand-typed tables, and the CSS 3D animation uses a rotation that tests prove matches the engine sticker for sticker (`src/shared/view3d.ts`). `swipeMove` turns a push on a sticker into the right layer turn, and tests check all 96 sticker-and-direction cases.
- **Reddit pieces** (`src/server/index.ts`). The Devvit scheduler posts a new twist at 00:01 UTC every day. Redis stores crowd stats, leaderboards (sorted sets) and streaks. Each post gets one pinned scores comment, and shared results go underneath it as replies. Crafted twists become their own posts.
- **Small and fast**: no game engine. The client is under 55 KB of script (about 19 KB gzipped) plus CSS and bundled fonts.

## Tests

```bash
npm test
```

There are 615 tests. Among them:

- Position counts by depth match the known values for the 2x2 cube: 1, 9, 54, 321, 1,847, 9,992, 50,136 and 227,536.
- The solver gives the exact optimal distance on 120 random scrambles, checked against an independent breadth-first search to depth 7.
- Every daily puzzle for the first year (365 days) is exactly par turns from solved.
- The animation matches the engine for all 18 moves.
- Server rules: replay checks, first-finish-only, streaks, the leaderboard order and the share filter.

## Develop

```bash
npm install
npm run dev:client   # local preview at http://localhost:5199 (scores stay in the browser)
npm test
npm run login        # devvit login
npm run deploy       # build and devvit upload
npm run dev          # devvit playtest in your test subreddit
```

Moderators can also use the subreddit menu item "Post today's Twist" to post the daily by hand.

## Notes

"Twist of the Day" is an original game. It uses no third-party trademarks, names or artwork.

## License

MIT. See [LICENSE](LICENSE).
