import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dailyPuzzle, parForDay, dateOfDay } from '../src/shared/daily';
import { distance, distanceTable } from '../src/shared/solver';

describe('claims in docs/CLAIMS.md', () => {
  it('table size is 12,224', () => expect(distanceTable().size).toBe(12224));
  it('every daily puzzle for a year is exactly par turns from solved', () => {
    for (let d = 1; d <= 365; d++) {
      const p = dailyPuzzle(d);
      expect(distance(p.state, p.par)).toBe(p.par);
    }
  }, 120_000);
  it('weekly ladder', () => {
    const byWeekday: Record<number, number> = {};
    for (let d = 1; d <= 7; d++) byWeekday[dateOfDay(d).getUTCDay()] = parForDay(d);
    expect(byWeekday).toEqual({ 1: 3, 2: 3, 3: 4, 4: 4, 5: 5, 6: 5, 0: 6 });
  });
  it('client script is under 55 KB', () => {
    const dir = 'dist/client/assets';
    if (!existsSync(dir)) return; // only after a build
    const js = readdirSync(dir).filter((f) => f.endsWith('.js'));
    const total = js.reduce((n, f) => n + statSync(`${dir}/${f}`).size, 0);
    expect(total).toBeLessThan(55_000);
  });
});
