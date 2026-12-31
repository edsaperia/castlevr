// Rain and snow round the player, all in one draw. Every drop goes round in a box that goes with them, and none is seen under a roof:
// a small picture of how high things stand here tells the graphics chip where it has to stop.
import * as THREE from 'three';
import { metres } from '../scale';

/** The box, in metres, and how many drops are in it. */
const BOX = { wide: 26, high: 15 };
const DROPS = 1500;
/** The picture of the roofs: so many squares each way, each so wide, in metres. It goes round and round as the player goes on. */
const SQUARES = 32;
const SQUARE = 1.5;
/** How many squares are looked at anew for one picture. */
const LOOKS = 40;

export interface Falls { /** How much of each there is, from 0 to 1. */ rain: number; snow: number; wind: number }

export function createRain(topAt: (x: number, z: number) => number) {
  const roofs = new Float32Array(SQUARES * SQUARES).fill(1e3);
  const known = new Array<string>(SQUARES * SQUARES).fill('');
  const picture = new THREE.DataTexture(roofs, SQUARES, SQUARES, THREE.RedFormat, THREE.FloatType);
  picture.needsUpdate = true;
  const shape = new THREE.InstancedBufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.setAttribute('seat', new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS * 4 }, () => Math.random()), 4));
  shape.instanceCount = 0;
  const uniforms = {
    roofs: { value: picture }, eye: { value: new THREE.Vector3() }, moved: { value: new THREE.Vector3() }, way: { value: new THREE.Vector3(0, -1, 0) },
    size: { value: new THREE.Vector2() }, colour: { value: new THREE.Color() }, strength: { value: 0 }, sways: { value: 0 }, time: { value: 0 },
  };
  const object = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 seat;
      uniform sampler2D roofs; uniform vec3 eye, moved, way; uniform vec2 size; uniform float strength, sways, time;
      varying vec2 at; varying float shown;
      void main() {
        const vec3 box = vec3(${BOX.wide.toFixed(1)}, ${BOX.high.toFixed(1)}, ${BOX.wide.toFixed(1)});
        at = position.xy;
        // In metres, and the same for both eyes.
        vec3 p = mod(seat.xyz * box + moved - eye, box) - box * vec3(0.5, 0.4, 0.5) + eye;
        p.xz += sways * vec2(sin(time * (0.6 + seat.w) + seat.x * 40.0), cos(time * (0.5 + seat.w) + seat.z * 40.0));
        ivec2 square = ivec2(mod(floor(p.xz / ${SQUARE.toFixed(1)}), ${SQUARES.toFixed(1)}));
        float roof = texelFetch(roofs, square, 0).r;
        vec3 off = abs(p - eye) / (box * 0.5);
        float far = length(p - eye);
        // Faint at the sides of the box, so that none comes or goes at once, and gone right before the eyes.
        shown = strength * (1.0 - smoothstep(0.7, 1.0, max(off.x, off.z))) * smoothstep(0.7, 2.0, far) * step(roof, p.y);
        vec3 right = normalize(cross(way, p - eye + vec3(0.0, 0.001, 0.0)));
        vec3 place = p + right * at.x * size.x * (0.7 + 0.6 * seat.w) - way * at.y * size.y * (0.7 + 0.6 * seat.w);
        gl_Position = shown > 0.0 ? projectionMatrix * viewMatrix * vec4(place * ${metres(1).toFixed(3)}, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 colour; varying vec2 at; varying float shown;
      void main() {
        gl_FragColor = vec4(colour, shown * (1.0 - smoothstep(0.3, 1.0, length(at))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  object.name = 'rain';
  object.frustumCulled = false;
  object.renderOrder = 6;
  let turn = 0;

  return {
    object,
    /** What stood here may be gone, or something new may stand here. */
    forget() { known.fill(''); },
    /** `eye` in metres. */
    draw(seconds: number, eye: { x: number; y: number; z: number }, { rain, snow, wind }: Falls, light: THREE.Color) {
      const much = Math.max(rain, snow);
      shape.instanceCount = Math.round(DROPS * Math.min(1, much * 1.2));
      if (!shape.instanceCount) return;
      const isSnow = snow > rain;
      const [cx, cz] = [Math.floor(eye.x / SQUARE), Math.floor(eye.z / SQUARE)];
      let isNew = false;
      for (let looks = 0, k = 0; k < SQUARES * SQUARES && looks < LOOKS; k++, turn = (turn + 1) % (SQUARES * SQUARES)) {
        const [a, b] = [turn % SQUARES, Math.floor(turn / SQUARES)];
        // The one of all the squares with this place in the picture that is nearest to the player.
        const near = (at: number, middle: number) => at + SQUARES * Math.round((middle - at) / SQUARES);
        const [x, z] = [near(a, cx), near(b, cz)];
        const key = `${x} ${z}`;
        if (known[turn] === key) continue;
        known[turn] = key;
        roofs[turn] = topAt((x + 0.5) * SQUARE, (z + 0.5) * SQUARE);
        isNew = true;
        looks++;
      }
      if (isNew) picture.needsUpdate = true;
      const [falls, blows] = isSnow ? [1.3, 0.3 + 1.6 * wind] : [11, 4 * wind];
      uniforms.way.value.set(blows, -falls, blows * 0.4).normalize();
      const { moved } = uniforms;
      const round = (value: number, box: number) => ((value % box) + box) % box;
      moved.value.set(round(moved.value.x + blows * seconds, BOX.wide), round(moved.value.y - falls * seconds, BOX.high), round(moved.value.z + blows * 0.4 * seconds, BOX.wide));
      uniforms.time.value += seconds;
      uniforms.eye.value.set(eye.x, eye.y, eye.z);
      uniforms.sways.value = isSnow ? 0.35 : 0;
      if (isSnow) uniforms.size.value.set(0.022, 0.022);
      else uniforms.size.value.set(0.006, 0.28);
      uniforms.colour.value.copy(light);
      uniforms.strength.value = (isSnow ? 0.85 : 0.38) * Math.min(1, much * 2);
    },
  };
}
