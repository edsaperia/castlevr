import { expect, it } from 'vitest';
import { aww, fizz, found, giggle, oof, pop, round, spinUp, thump, tread, twinkle } from '../src/vr/crackle';

it('makes sounds that can be heard and are not broken', () => {
  for (const [name, sound] of Object.entries({ aww: aww(2), fizz: fizz(), found: found(), giggle: giggle(1), oof: oof(2), pop: pop(), round: round(), spinUp: spinUp(2), thump: thump(), tread: tread(), twinkle: twinkle() })) {
    const peak = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    expect(sound.every(Number.isFinite), name).toBe(true);
    expect(peak, name).toBeGreaterThan(0.2);
    expect(peak, name).toBeLessThanOrEqual(1);
  }
});
