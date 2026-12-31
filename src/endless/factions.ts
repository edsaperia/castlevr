// Whose land each stretch of the bridge is: a mech faction with paint of its own and its own way of fighting, in all its sizes.
import type { MechPaint } from '../mechs/models';
import type { Ways } from '../vr/foes';
import { inTurn } from './lands';
import { stretchOf } from './layout';

export interface Faction extends MechPaint { name: string; /** What they are known for, to be told as one comes to their castle. */ known: string; /** Where they fight otherwise than the usual mech. */ ways: Partial<Ways> }
const [DIGITAL, FLECK, SPLINTER, WOODLAND, HAZARD] = [0, 1, 2, 3, 4];
/** Nightfactor's own, by their names and colours there. */
export const FACTIONS: readonly Faction[] = [
  { name: 'Canopy Rangers', pattern: WOODLAND, colours: [0x2f8a3a, 0x9ac43a, 0x1e3a22, 0xd0a84a],
    known: 'one long, careful shot', ways: { gun: 'lance', reload: [3.5, 6], range: 200, keeps: { near: 35, far: 75 }, most: 2, next: [4, 9], hue: 0x9aff50 } },
  { name: 'Crimson Pact', pattern: SPLINTER, colours: [0xc82020, 0xf06048, 0x401010, 0xf0d0c0],
    known: 'dashing, in your face', ways: { gun: 'bolts', volley: { many: 5, apart: 0 }, reload: [1.8, 3], pace: 1.7, range: 45, keeps: { near: 6, far: 13.5 }, hurries: 3.5, dashes: { every: [1.6, 3.2], for: 0.7, leaps: 0 }, strafes: true, hue: 0xff3018 } },
  { name: 'Glacier Corps', pattern: DIGITAL, colours: [0x3a7ad0, 0xe8f0f8, 0x1e3a68, 0x8ac0ec],
    known: 'slow orbs that follow you', ways: { gun: 'orbs', volley: { many: 2, apart: 0.7 }, reload: [3.5, 5.5], pace: 0.5, range: 90, keeps: { near: 12, far: 27 }, sends: 'large', hue: 0x60b8ff } },
  { name: 'Tiger Battalion', pattern: SPLINTER, colours: [0xf07818, 0xf8d040, 0x201810, 0xfff0d0],
    known: 'mortars, three at a time', ways: { volley: { many: 3, apart: 0.45 }, reload: [3.5, 6], error: 3, range: 140, keeps: { near: 25, far: 50 }, hue: 0xff8a20 } },
  { name: 'Flamingo Brigade', pattern: FLECK, colours: [0xf088c0, 0xffd6ea, 0xc0306a, 0x502040],
    known: 'small, many, and leaping', ways: { gun: 'bolts', reload: [2.5, 5], error: 2.5, pace: 1.2, range: 70, keeps: { near: 9.5, far: 19.5 }, hurries: 2.6, dashes: { every: [2, 5], for: 0.8, leaps: 1.6 }, strafes: true, most: 6, next: [1, 3], sends: 'small', hue: 0xff70b8 } },
  { name: 'Garrison Guard', pattern: SPLINTER, colours: [0x1f3a8a, 0x2f5cc8, 0x101c48, 0xd8a838],
    known: 'steady, and good shots', ways: { gun: 'bolts', volley: { many: 3, apart: 0.22 }, reload: [2.2, 3.6], error: 0.5, range: 120, keeps: { near: 18, far: 38 }, hue: 0xffc850 } },
  { name: 'Acid Cohort', pattern: WOODLAND, colours: [0x80e030, 0x7a2ab0, 0x1a2a10, 0xd8f888],
    known: 'bombs that bounce', ways: { gun: 'bombs', volley: { many: 2, apart: 0.5 }, reload: [2.8, 4.8], error: 2, range: 70, keeps: { near: 12, far: 22.5 }, hurries: 2.4, dashes: { every: [4, 7], for: 0.9, leaps: 2.2 }, hue: 0xa0ff30 } },
  { name: 'City Works', pattern: HAZARD, colours: [0xf0c018, 0x161616, 0xf0c018, 0x161616],
    known: 'miniguns, and no hurry', ways: { volley: { many: 2, apart: 0.35 }, reload: [1.4, 2.6], error: 1.6, pace: 0.55, range: 110, keeps: { near: 12, far: 24 }, sends: 'gunners', hue: 0xffd030 } },
  { name: 'Arctic Watch', pattern: DIGITAL, colours: [0xeef2f4, 0xb0bcc6, 0x5a6a78, 0x1e242a],
    known: 'rockets from far away', ways: { gun: 'rockets', volley: { many: 2, apart: 0.5 }, reload: [4, 6.5], range: 200, keeps: { near: 30, far: 65 }, next: [4, 9], hue: 0xd8ecff } },
  { name: 'Violet Order', pattern: FLECK, colours: [0x7a3ac0, 0xc890f0, 0x2a1440, 0xe050b0],
    known: 'a ring of slow orbs', ways: { gun: 'orbs', volley: { many: 5, apart: 0 }, reload: [4, 6], pace: 0.7, range: 80, keeps: { near: 13.5, far: 25.5 }, most: 2, hue: 0xb060ff } },
  { name: 'Dusk Lancers', pattern: WOODLAND, colours: [0xe09a28, 0xc8461e, 0xf0dc9a, 0x6a3a20],
    known: 'quick lances, never still', ways: { gun: 'lance', reload: [2, 3.6], error: 2.5, pace: 1.5, range: 130, keeps: { near: 12, far: 25.5 }, strafes: true, hue: 0xffa838 } },
  { name: 'Voltage Guard', pattern: DIGITAL, colours: [0x1e60e8, 0x40d0f0, 0x0a1a50, 0xf0f4ff],
    known: 'long, quick bursts', ways: { gun: 'bolts', volley: { many: 7, apart: 0.12 }, reload: [2.6, 4], error: 1.6, pace: 1, range: 100, keeps: { near: 12, far: 24 }, strafes: true, hue: 0x40d0ff } },
  { name: 'Sugar Riot', pattern: FLECK, colours: [0xd02a6a, 0xf0a020, 0x2a1a3a, 0x40c0b0],
    known: 'a leaping mob, with bombs', ways: { gun: 'bombs', reload: [2.4, 5], error: 3.5, pace: 1.4, range: 35, keeps: { near: 8, far: 18 }, hurries: 3.2, dashes: { every: [1.8, 4], for: 0.8, leaps: 1.8 }, most: 5, next: [1.5, 4], sends: 'small', hue: 0x50e8d8 } },
  { name: 'Neon Crew', pattern: DIGITAL, colours: [0x1c1a22, 0x34204e, 0x6a2ab8, 0xe02a9a],
    known: 'rockets on the run', ways: { gun: 'rockets', reload: [2.4, 4], error: 1.5, pace: 1.6, range: 120, keeps: { near: 11, far: 22.5 }, strafes: true, hue: 0xff40b8 } },
];

/** The two that hold a castle and the land beyond it. Of the first of them each comes once before any comes again. */
export function factionsOf(seed: number, number: number): readonly [Faction, Faction] {
  const stretch = stretchOf(seed, number);
  const first = inTurn(FACTIONS, seed, stretch, 0);
  const second = inTurn(FACTIONS, seed, stretch, 2);
  return [first, second === first ? FACTIONS[(FACTIONS.indexOf(first) + 5) % FACTIONS.length] : second];
}
