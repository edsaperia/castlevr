// How the church in VR moves its player and its sun, as plain numbers.

/** Hours of the day for each second: a day and a night take six minutes, for the shadows need not be thrown anew so often. */
const SUN_PACE = 24 / 360;
export const hourAfter = (hour: number, seconds: number): number => (hour + seconds * SUN_PACE) % 24;

/** Metres a second with the stick right over: a slow run, for it is a big church. */
export const PACE = 3.5;
/** A stick at rest is never quite at 0. */
const AT_REST = 0.15;

/** How far the left stick takes the player, in metres. `yaw` is the way they look, 0 along -z and growing to their left. */
export function stepOf(stick: { x: number; y: number }, yaw: number, seconds: number, pace = PACE): { x: number; z: number } {
  const push = Math.min(Math.hypot(stick.x, stick.y), 1);
  if (push < AT_REST) return { x: 0, z: 0 };
  const far = ((push - AT_REST) / (1 - AT_REST)) * pace * seconds / Math.hypot(stick.x, stick.y);
  // A stick pushed forward reads as less than 0, and forward is -z.
  const [aside, back] = [stick.x * far, stick.y * far];
  return { x: aside * Math.cos(yaw) + back * Math.sin(yaw), z: back * Math.cos(yaw) - aside * Math.sin(yaw) };
}

/** Radians a second with the stick right over. */
const TURNS = 2;

/** How far the right stick turns the player, to their left if more than 0: gently at first, for a careful aim. */
export function turnOf(x: number, seconds: number): number {
  const push = Math.min(Math.abs(x), 1);
  if (push < AT_REST) return 0;
  return -Math.sign(x) * ((push - AT_REST) / (1 - AT_REST)) ** 1.5 * TURNS * seconds;
}
