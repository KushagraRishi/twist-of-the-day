# Claims (each one is checked by test/claims.test.ts)

| Claim | Where it is checked |
|---|---|
| The solver table holds every position of the 2x2 cube within 5 turns of solved: 12,224 positions | claims.test.ts |
| Positions by depth are 1, 9, 54, 321, 1,847, 9,992 (and 50,136 at depth 6, 227,536 at depth 7), the known values for the 2x2 cube | solver.test.ts, claims.test.ts |
| Every daily puzzle for the first 365 days is exactly par turns from solved | claims.test.ts |
| Par climbs through the week: Mon 3, Tue 3, Wed 4, Thu 4, Fri 5, Sat 5, Sun 6 | claims.test.ts |
| The solver finds an optimal solution to a 7-turn scramble in under 2 seconds | solver.test.ts |
| The client script is under 55 KB raw (about 19 KB gzipped) | claims.test.ts (after `npm run build:client`) |
| The turn animation matches the engine for all 18 moves | view3d.test.ts |
| Pushing any sticker in any of 4 directions turns the layer that holds it, the way the finger went (all 96 cases) | cube.test.ts |
| The solver always answers: no position needs more than 11 turns in the tests' random 40-turn scrambles | solver.test.ts |
