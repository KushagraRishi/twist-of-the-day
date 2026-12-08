# Judge guide (one minute)

1. Open the demo post and tap **Play**. The cube is exactly par turns from solved (3 on Monday, rising to 6 on Sunday).
2. Tap a colour's arrows to turn that face. Drag the cube to look around. The small map shows all six faces.
3. Stuck? **Hint** shows one move on a perfect path.
4. When you solve it, you see today's crowd: the spread of turn counts, the percent perfect, the most common first colour, and the top 5.
5. **Share in comments** posts a spoiler-free result under the pinned scores comment.
6. **Craft a twist** lets you scramble a cube and post it. The solver checks the true distance first.

What to look at in the code: `src/shared/solver.ts` (optimal solver), `src/shared/daily.ts` (proven daily puzzles), `src/server/logic.ts` (server-side replay scoring), `test/` (501 tests).
