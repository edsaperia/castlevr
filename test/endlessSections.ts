import { setWidth } from '../src/endless/layout';
import { makeSection, type Made } from '../src/endless/make';
import { widthOf } from '../src/endless/world';
import type { Spot } from '../src/maze/walking';

const made = new Map<string, Made>();
/** A run of sections, each made as the game makes it. */
export function sections(seed: number, width: number, from: number, many: number): Made[] {
  setWidth(width);
  return Array.from({ length: many }, (_, k) => {
    const number = from + k;
    const key = [seed, width, number].join();
    if (!made.has(key)) made.set(key, makeSection({ seed, number, bridge: width, width: widthOf(seed, number, width), before: number ? widthOf(seed, number - 1, width) : 0, after: widthOf(seed, number + 1, width) }, {}));
    return made.get(key)!;
  });
}
/** How many ways there are from some spots to others that share no spot, up to `most`. */
export function waysThrough(spots: readonly Spot[], from: number[], to: Set<number>, most: number): number {
  const [taken, before] = [new Map<number, number>(), new Map<number, number>()];
  let ways = 0;
  while (ways < most) {
    // One step of the usual search: into a spot, and out of it, are two places.
    const seen = new Map<number, number>();
    const queue: number[] = [];
    for (const s of from) if (!before.has(s) && !taken.has(s)) { seen.set(s * 2, -1); queue.push(s * 2); }
    let end = -1;
    for (let k = 0; k < queue.length && end < 0; k++) {
      const at = queue[k];
      const [spot, isOut] = [at >> 1, at & 1];
      const go = (next: number) => { if (!seen.has(next)) { seen.set(next, at); queue.push(next); } };
      if (isOut) {
        if (to.has(spot) && !taken.has(spot)) { end = at; break; }
        for (const n of spots[spot].next) if (taken.get(spot) !== n && spots[n].size >= 0) go(n * 2);
        if (taken.has(spot)) go(spot * 2);
      } else if (!taken.has(spot)) go(spot * 2 + 1);
      else if (before.get(spot)! >= 0) go(before.get(spot)! * 2 + 1);
    }
    if (end < 0) break;
    ways++;
    const trail = [end];
    while (seen.get(trail[0])! >= 0) trail.unshift(seen.get(trail[0])!);
    const [added, dropped]: [[number, number][], [number, number][]] = [[], []];
    for (let k = 0; k + 1 < trail.length; k++) {
      const [a, b] = [trail[k], trail[k + 1]];
      if (a >> 1 === b >> 1) continue;
      if (a & 1) added.push([a >> 1, b >> 1]);
      else dropped.push([b >> 1, a >> 1]);
    }
    const edges = new Set([...taken].filter(([, n]) => n >= 0).map(([a, b]) => `${a} ${b}`));
    const ends = [...taken].filter(([, n]) => n < 0).map(([a]) => a).concat(end >> 1);
    for (const [a, b] of dropped) edges.delete(`${a} ${b}`);
    for (const [a, b] of added) edges.add(`${a} ${b}`);
    const starts = [...before].filter(([, n]) => n < 0).map(([a]) => a).concat(trail[0] >> 1);
    taken.clear();
    before.clear();
    for (const s of starts) before.set(s, -1);
    for (const s of ends) taken.set(s, -1);
    for (const one of edges) { const [a, b] = one.split(' ').map(Number); taken.set(a, b); before.set(b, a); }
  }
  return ways;
}
