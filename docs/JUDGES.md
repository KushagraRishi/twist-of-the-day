# Judge guide (one minute)

1. Open the demo post and tap **Play**. The cube is exactly par turns from solved (3 on Monday, rising to 6 on Sunday).
2. Swipe the cube. Push any sticker and its row or column turns. It is a 2x2, so there are no fixed middles and every push works. The first time, a ghost finger shows the first turn. Kip, the mascot, smiles when a turn brought the cube closer. The small cube in the corner shows the far side; tap it to flip the big one.
3. Stuck? **Hint** makes the ghost finger show one turn on a perfect path.
4. When you solve it, you see today's crowd: the spread of turn counts, the percent perfect, the most common first layer, and the top 5.
5. **Share in comments** posts a spoiler-free result under the pinned scores comment.
6. **Craft a twist** lets you scramble a cube and post it. The solver checks the true distance first.

What to look at in the code: `src/shared/solver.ts` (optimal solver), `src/shared/daily.ts` (proven daily puzzles), `src/server/logic.ts` (server-side replay scoring), `test/` (615 tests).
