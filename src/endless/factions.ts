// Whose land each stretch of the bridge is: a mech faction with paint of its own, in all its sizes.
import type { MechPaint } from '../mechs/models';
import { hash01 } from '../materials/noise';
import { STRETCH } from './settings';

export interface Faction extends MechPaint { name: string }
const [DIGITAL, FLECK, SPLINTER, WOODLAND, HAZARD] = [0, 1, 2, 3, 4];
/** Nightfactor's own, by their names and colours there. */
export const FACTIONS: readonly Faction[] = [
  { name: 'Canopy Rangers', pattern: WOODLAND, colours: [0x2f8a3a, 0x9ac43a, 0x1e3a22, 0xd0a84a] },
  { name: 'Crimson Pact', pattern: SPLINTER, colours: [0xc82020, 0xf06048, 0x401010, 0xf0d0c0] },
  { name: 'Glacier Corps', pattern: DIGITAL, colours: [0x3a7ad0, 0xe8f0f8, 0x1e3a68, 0x8ac0ec] },
  { name: 'Tiger Battalion', pattern: SPLINTER, colours: [0xf07818, 0xf8d040, 0x201810, 0xfff0d0] },
  { name: 'Flamingo Brigade', pattern: FLECK, colours: [0xf088c0, 0xffd6ea, 0xc0306a, 0x502040] },
  { name: 'Garrison Guard', pattern: SPLINTER, colours: [0x1f3a8a, 0x2f5cc8, 0x101c48, 0xd8a838] },
  { name: 'Acid Cohort', pattern: WOODLAND, colours: [0x80e030, 0x7a2ab0, 0x1a2a10, 0xd8f888] },
  { name: 'City Works', pattern: HAZARD, colours: [0xf0c018, 0x161616, 0xf0c018, 0x161616] },
  { name: 'Arctic Watch', pattern: DIGITAL, colours: [0xeef2f4, 0xb0bcc6, 0x5a6a78, 0x1e242a] },
  { name: 'Violet Order', pattern: FLECK, colours: [0x7a3ac0, 0xc890f0, 0x2a1440, 0xe050b0] },
  { name: 'Dusk Lancers', pattern: WOODLAND, colours: [0xe09a28, 0xc8461e, 0xf0dc9a, 0x6a3a20] },
  { name: 'Voltage Guard', pattern: DIGITAL, colours: [0x1e60e8, 0x40d0f0, 0x0a1a50, 0xf0f4ff] },
  { name: 'Sugar Riot', pattern: FLECK, colours: [0xd02a6a, 0xf0a020, 0x2a1a3a, 0x40c0b0] },
  { name: 'Neon Crew', pattern: DIGITAL, colours: [0x1c1a22, 0x34204e, 0x6a2ab8, 0xe02a9a] },
];

/** Each comes once before any comes again. */
export function factionOf(seed: number, number: number): Faction {
  const stretch = Math.max(0, Math.floor(number / STRETCH));
  const round = Math.floor(stretch / FACTIONS.length);
  const order = FACTIONS.map((one, k) => ({ one, at: hash01(seed % 65521, round * 100 + k) })).sort((a, b) => a.at - b.at);
  return order[stretch % FACTIONS.length].one;
}
