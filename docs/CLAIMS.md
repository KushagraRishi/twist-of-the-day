# Claims (each one is checked by test/claims.test.ts)

| Claim | Where it is checked |
|---|---|
| The solver table holds every position within 4 turns of solved: 46,741 positions | claims.test.ts |
| Positions by depth are 1, 18, 243, 3,240, 43,239 (and 574,908 at depth 5), the known values for the cube | solver.test.ts, claims.test.ts |
| Every daily puzzle for the first 365 days is exactly par turns from solved | claims.test.ts |
| Par climbs through the week: Mon 3, Tue 3, Wed 4, Thu 4, Fri 5, Sat 5, Sun 6 | claims.test.ts |
| The solver finds an optimal solution to a 7-turn scramble in under 2 seconds | solver.test.ts |
| The client script is under 50 KB raw (about 18 KB gzipped) | claims.test.ts (after `npm run build:client`) |
| The turn animation matches the engine for all 18 moves | view3d.test.ts |
