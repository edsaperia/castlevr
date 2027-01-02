// The endless bridge's measures, in one place, to be changed at will. In metres.

/** How wide the bridge is unless it is asked for otherwise: any number from `LEAST` to `MOST`. */
export const WIDTH = { usual: 108, least: 84, most: 120 };
/** Those that the pause menu goes through. */
export const WIDTHS = [84, 96, 108, 120] as const;
/** Some sections are narrower or wider than the rest: how much, and as often as each stands here. */
export const VARIES = [1, 1, 1, 1, 0.7, 1.25] as const;
/** How long most sections in the open are: a multiple of the walkers' net, of 1.5. */
export const LENGTH = 72;
/** How long a strip of a section is, for what is shown only from near by. */
export const STRIP = 24;
/** How many castles have eight sides, and how many cells of 6 metres longer than broad the others may be. */
export const CASTLE = { round: 0.4, lengths: [-2, 0, 0, 2] };
/** How far it is from one castle to the next, the way from the rotunda that it starts with to the first one, how often two are near each other, and how long the way is then before and after. */
export const GAPS = { least: 30, most: 300, first: 96, short: 0.28, apart: 126 };
/** How far before the player and behind them there are sections. */
export const AHEAD = 220;
export const BEHIND = 100;
/** Sections are kept so much further than they are built. */
export const SLACK = 60;

/** A width that can be built: whole steps of 12, as its castles are made of whole cells on both sides of its middle. */
export const fitWidth = (width: number) => Math.round(Math.min(WIDTH.most, Math.max(WIDTH.least, Number.isFinite(width) ? width : WIDTH.usual)) / 12) * 12;
/** How broad, deep and high the machines are that mechs come out of, and how much floor there is round them, in metres. */
export const WORKS = { wide: 5.4, deep: 4.2, high: 5, free: 3, /** The tallest that goes through its mouth. */ lets: 3.4 };
/** One more each time that the same seed no longer makes the same bridge: `test/generation.test.ts` says when. The names of spots hold it. */
export const GENERATION = 6;
