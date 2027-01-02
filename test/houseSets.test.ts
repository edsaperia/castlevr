import { expect, it } from 'vitest';
import { SETS } from '../src/endless/houseSets';
import { boundsOf, partOf, setWidth } from '../src/endless/layout';
import { BEHIND, SLACK } from '../src/endless/settings';

it('has the stone of a castle free long before anybody comes to it', () => {
  setWidth(108);
  let least = Infinity;
  for (let seed = 0; seed < 200; seed++) for (let land = 0; land < 10; land++) {
    // Its set is free once the land that had it before is gone.
    const gone = partOf(seed, boundsOf(seed, land)[1]).far + BEHIND + SLACK;
    least = Math.min(least, partOf(seed, boundsOf(seed, land + SETS)[0]).far - gone);
  }
  expect(least).toBeGreaterThan(150);
});
