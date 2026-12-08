# Judge guide (one minute)

1. Open the demo post and tap **Play**. The cube is exactly par turns from solved (3 on Monday, rising to 6 on Sunday).
2. Each colour has two keys that spin the whole side with that colour in the middle. The side lights up while the rest of the cube fades. Drag the cube to look around; the small cube in the corner shows the far side, and tapping it flips the big one.
3. Stuck? **Hint** shows one move on a perfect path.
4. When you solve it, you see today's crowd: the spread of turn counts, the percent perfect, the most common first colour, and the top 5.
5. **Share in comments** posts a spoiler-free result under the pinned scores comment.
6. **Craft a twist** lets you scramble a cube and post it. The solver checks the true distance first.

What to look at in the code: `src/shared/solver.ts` (optimal solver), `src/shared/daily.ts` (proven daily puzzles), `src/server/logic.ts` (server-side replay scoring), `test/` (501 tests).
