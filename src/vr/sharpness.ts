// How sharp the picture is in a headset: a little less where it would come too late, and all of it again where there is time for it.
/** The least that it goes down to, as a share of the full breadth and height, and by how much at a time. */
const LEAST = 0.65;
const DOWN = 0.1;
const UP = 0.05;
/** Pictures that are looked at together. */
const MANY = 36;
/** Seconds that it goes well before more is tried, at first and at most, and that it is left alone where less was no help. */
const TRIES = [6, 60] as const;
const LEAVES = 60;

/** `pass` takes the seconds from one picture to the next, and those that the headset wants there to be, and gives how sharp to draw. */
export function createSharpness() {
  let scale = 1;
  let took: number[] = [];
  /** What it took at the full size, the last time that was too long. */
  let before = 0;
  let well = 0;
  let wait: number = TRIES[0];
  let isTried = false;
  let left = 0;
  return {
    scale: () => scale,
    pass(seconds: number, wanted: number): number {
      if (left > 0) { left -= seconds; return scale; }
      took.push(seconds);
      if (took.length < MANY) return scale;
      const middle = [...took].sort((a, b) => a - b)[MANY / 2];
      const all = took.reduce((sum, one) => sum + one, 0);
      took = [];
      if (middle > wanted * 1.2) {
        well = 0;
        // What was just tried was too much: it waits longer before the next time.
        if (isTried) wait = Math.min(TRIES[1], wait * 2);
        isTried = false;
        if (scale === 1) before = middle;
        if (scale > LEAST) scale = Math.max(LEAST, scale - DOWN);
        else if (middle > before * 0.9) {
          // It is not the drawing of the dots that takes so long.
          scale = 1;
          left = LEAVES;
        }
        return scale;
      }
      well += all;
      if (scale < 1 && well > wait) {
        scale = Math.min(1, scale + UP);
        well = 0;
        isTried = true;
      } else if (well > TRIES[0]) isTried = false;
      return scale;
    },
  };
}
