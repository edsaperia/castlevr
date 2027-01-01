// Sines, logarithms and the like that come out the very same everywhere. Browsers are free to have the last digit of theirs as they
// like, and do, from one version to the next: where something is only just so, that makes another castle out of the same seed. These
// are made of nothing but sums, products and square roots, which are the same in all of them. Whatever decides how a bridge is made
// has to use these, and not those of `Math`.
const HALF_PI = Math.PI / 2;
/** A quarter of a turn in two parts, so that many of them can be taken off without loss. */
const [QUARTER, REST] = [1.5707963267341256, 6.077100506506192e-11];
const SIN = [3, 5, 7, 9, 11, 13, 15, 17].map((n) => n * (n - 1));
const COS = [2, 4, 6, 8, 10, 12, 14, 16, 18].map((n) => n * (n - 1));

function series(x: number, first: number, steps: readonly number[]): number {
  const square = x * x;
  let [sum, term] = [0, first];
  for (const step of steps) { term = (-term * square) / step; sum += term; }
  return first + sum;
}
function turned(x: number, by: number): number {
  const quarters = Math.round(x / HALF_PI);
  const left = x - quarters * QUARTER - quarters * REST;
  const which = (((quarters + by) % 4) + 4) % 4;
  const value = which % 2 ? series(left, 1, COS) : series(left, left, SIN);
  return which > 1 ? -value : value;
}
export const sin = (x: number): number => turned(x, 0);
export const cos = (x: number): number => turned(x, 1);
export const tan = (x: number): number => sin(x) / cos(x);

export function atan(x: number): number {
  if (x < 0) return -atan(-x);
  if (x > 1) return HALF_PI - atan(1 / x);
  if (x === 1) return Math.PI / 4;
  // Half the angle, and half of that.
  let small = x / (1 + Math.sqrt(1 + x * x));
  small /= 1 + Math.sqrt(1 + small * small);
  const square = small * small;
  let [sum, power] = [0, small];
  for (let n = 3; n < 27; n += 2) { power *= -square; sum += power / n; }
  return 4 * (small + sum);
}
export function atan2(y: number, x: number): number {
  const isBack = x < 0 || Object.is(x, -0);
  if (y === 0) return isBack ? (Object.is(y, -0) ? -Math.PI : Math.PI) : y;
  if (x === 0) return y > 0 ? HALF_PI : -HALF_PI;
  const angle = Math.abs(y) > Math.abs(x) ? HALF_PI - atan(Math.abs(x / y)) : atan(Math.abs(y / x));
  const up = isBack ? Math.PI - angle : angle;
  return y < 0 ? -up : up;
}
export const asin = (x: number): number => atan2(x, Math.sqrt((1 - x) * (1 + x)));
export const acos = (x: number): number => atan2(Math.sqrt((1 - x) * (1 + x)), x);

export function log(x: number): number {
  if (!(x > 0) || x === Infinity) return x === 0 ? -Infinity : x === Infinity ? x : NaN;
  let [twos, left] = [0, x];
  while (left > Math.SQRT2) { left /= 2; twos++; }
  while (left < Math.SQRT1_2) { left *= 2; twos--; }
  const part = (left - 1) / (left + 1);
  const square = part * part;
  let [sum, power] = [0, part];
  for (let n = 1; n < 25; n += 2) { sum += power / n; power *= square; }
  return 2 * sum + twos * Math.LN2;
}
export const log2 = (x: number): number => log(x) / Math.LN2;
export function exp(x: number): number {
  if (x < -745) return 0;
  const twos = Math.round(x / Math.LN2);
  const left = x - twos * Math.LN2;
  let [sum, term] = [1, 1];
  for (let n = 1; n < 18; n++) { term *= left / n; sum += term; }
  for (let k = 0; k < Math.abs(twos); k++) sum *= twos > 0 ? 2 : 0.5;
  return sum;
}
export const pow = (x: number, by: number): number => {
  if (x === 0) return by === 0 ? 1 : 0;
  if (!Number.isInteger(by) || Math.abs(by) > 64) return exp(by * log(x));
  let product = 1;
  for (let k = 0; k < Math.abs(by); k++) product *= x;
  return by < 0 ? 1 / product : product;
};
