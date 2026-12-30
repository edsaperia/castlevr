// The endless bridge's measures, in one place, to be changed at will. In metres.

/** How wide the bridge is unless it is asked for otherwise: any number from `LEAST` to `MOST`. */
export const WIDTH = { usual: 60, least: 24, most: 120 };
/** Those that the pause menu goes through. */
export const WIDTHS = [36, 60, 84, 108] as const;
/** Some sections are narrower or wider than the rest: how much, and as often as each stands here. */
export const VARIES = [1, 1, 1, 1, 0.7, 1.25] as const;
/** How far it is from one section's start to the next: a multiple of the walkers' net, of 1.5. */
export const LENGTH = 72;
/** After so many sections comes a gate, and the land of another faction. */
export const STRETCH = 5;
/** Sections that are there before the player and behind them. */
export const AHEAD = 3;
export const BEHIND = 1;

/** A width that can be built: whole steps of 6. */
export const fitWidth = (width: number) => Math.round(Math.min(WIDTH.most, Math.max(WIDTH.least, Number.isFinite(width) ? width : WIDTH.usual)) / 6) * 6;
