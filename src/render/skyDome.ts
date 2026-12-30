import * as THREE from 'three';
import type { Colour } from '../sky/colour';
import type { Sky } from '../sky/sky';
import type { Direction } from '../sky/sun';

/** The sky is worked out for each pixel behind the scene, in the sRGB colours it is written in, and converted at the end. */
const FRAGMENT = `
  varying vec3 way;
  uniform vec3 horizon, middle, zenith;
  uniform vec3 sunWay, sunColour, glowColour, moonWay, moonColour, cloudColour;
  uniform float fogTop, sunCosine, sunVisibility, glowStrength, moonCosine, moonVisibility, stars, cloudCover, cloudStrength;

  float scatter(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float bumps(vec2 p) {
    vec2 c = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(scatter(vec3(c, 0)), scatter(vec3(c + vec2(1, 0), 0)), f.x),
      mix(scatter(vec3(c + vec2(0, 1), 0)), scatter(vec3(c + vec2(1, 1), 0)), f.x), f.y);
  }

  /**
   * The sky as the six sides of a box, each cut into squares with one star at most in each. A star keeps so far from the edges of
   * its square, and is so small, that they never cut it. "pixel" is how wide a dot of the picture is, as an angle: a headset
   * draws bigger dots towards the edges of the view, and there a star is wider and fainter, so that it stays round.
   */
  float starlight(vec3 d, float pixel) {
    const float squares = 24.0;
    vec3 a = abs(d);
    float side = a.x > a.y && a.x > a.z ? 0.0 : a.y > a.z ? 1.0 : 2.0;
    vec3 turned = side == 0.0 ? d.yzx : side == 1.0 ? d.zxy : d;
    float facing = sign(turned.z);
    vec2 at = turned.xy / abs(turned.z);
    vec2 square = floor(at * squares);
    vec3 seed = vec3(square, side * 2.0 + facing * 0.5 + 40.0);
    vec2 middle = (square + 0.5) / squares;
    // The squares look smaller towards the corners of the box, so fewer of them have a star there.
    float slant = 1.0 + dot(middle, middle);
    float draw = scatter(seed) * pow(slant, 1.5) / 0.147;
    if (draw > 1.0) return 0.0;
    vec2 star = middle + 0.6 * (vec2(scatter(seed + 7.0), scatter(seed + 17.0)) - 0.5) / squares;
    vec3 way = normalize(vec3(star, facing));
    way = side == 0.0 ? way.zxy : side == 1.0 ? way.yzx : way;
    const float small = 0.0021;
    float size = min(max(small, pixel * 1.6), 0.18 / squares / slant);
    float bright = (0.4 + 0.75 * fract(draw * 991.0)) * min(1.0, small / size);
    return bright * (1.0 - smoothstep(size * 0.15, size, length(d - way)));
  }

  void main() {
    vec3 d = normalize(way);
    // Worked out for every dot alike: inside an "if" some graphics chips get it wrong.
    float pixel = max(length(dFdx(d)), length(dFdy(d)));
    float up = max(d.y, 0.0);
    // Above the fog, if there is any: far things fade into its colour, and the sky behind them must match.
    float above = max(up - fogTop, 0.0);
    vec3 colour = mix(horizon, middle, smoothstep(0.0, 0.38, pow(above, 0.85)));
    colour = mix(colour, zenith, smoothstep(0.12, 1.0, above / (1.0 - fogTop)));

    float toSun = dot(d, sunWay);
    float moonDisc = smoothstep(moonCosine, moonCosine + 0.00006, dot(d, moonWay)) * moonVisibility;
    if (stars > 0.0) colour += starlight(d, pixel) * stars * (1.0 - moonDisc) * smoothstep(0.0, 0.25, d.y);

    // A wide glow that lies along the horizon when the sun is low, and a tight one round the sun.
    float wide = pow(max(0.5 + 0.5 * toSun, 0.0), 5.0) * exp(-3.5 * abs(d.y - max(sunWay.y, 0.0)));
    float tight = exp((toSun - 1.0) * 60.0);
    colour = mix(colour, glowColour, 0.8 * wide * glowStrength);
    colour = mix(colour, mix(glowColour, sunColour, 0.6), 0.65 * tight * glowStrength);
    colour = mix(colour, sunColour, smoothstep(sunCosine, sunCosine + 0.00006, toSun) * sunVisibility);

    float moonGlow = exp((dot(d, moonWay) - 1.0) * 120.0) * 0.22 * moonVisibility;
    colour = mix(colour, moonColour, max(moonDisc, moonGlow));

    if (cloudStrength > 0.0 && d.y > 0.0) {
      // Clouds lie on a flat sheet overhead, so they draw together into bands towards the horizon.
      vec2 sheet = d.xz / (d.y + 0.12) * vec2(0.55, 1.1);
      float cloud = bumps(sheet) * 0.55 + bumps(sheet * 2.3 + 5.0) * 0.3 + bumps(sheet * 5.1 + 11.0) * 0.15;
      float edge = 0.78 - 0.56 * cloudCover;
      cloud = smoothstep(edge - 0.16, edge + 0.22, cloud) * smoothstep(0.0, 0.22, above);
      colour = mix(colour, cloudColour, cloud * cloudStrength);
    }

    // A grain too fine to see, or the dark gradients would show steps.
    colour += (scatter(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 200.0;
    gl_FragColor = sRGBTransferEOTF(vec4(clamp(colour, 0.0, 1.0), 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Plan x is three's x, plan z is up (three's y), and plan y runs away from the viewer (three's -z). */
export const skyward = ({ x, y, z }: Direction) => new THREE.Vector3(x, z, -y);

export interface SkyDome {
  object: THREE.Mesh;
  show(sky: Sky): void;
}

/** The sky, behind everything else and always centred on the camera. */
export function createSkyDome(): SkyDome {
  const uniform = <T>(value: T) => ({ value });
  const uniforms = {
    horizon: uniform(new THREE.Color()), middle: uniform(new THREE.Color()), zenith: uniform(new THREE.Color()),
    sunWay: uniform(new THREE.Vector3()), sunColour: uniform(new THREE.Color()), sunCosine: uniform(1), sunVisibility: uniform(0),
    glowColour: uniform(new THREE.Color()), glowStrength: uniform(0),
    moonWay: uniform(new THREE.Vector3()), moonColour: uniform(new THREE.Color()), moonCosine: uniform(1), moonVisibility: uniform(0),
    stars: uniform(0), fogTop: uniform(0),
    cloudColour: uniform(new THREE.Color()), cloudCover: uniform(0), cloudStrength: uniform(0),
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    // Turned with the camera but never moved, and put at the furthest depth there is.
    vertexShader: `
      varying vec3 way;
      void main() {
        way = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: FRAGMENT,
  });
  const object = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), material);
  object.frustumCulled = false;
  // After the other solid things, so that the pixels they hide cost nothing.
  object.renderOrder = 1;

  /** Keeps the numbers as written, since the shader mixes them as they are. */
  const set = (target: { value: THREE.Color }, colour: Colour) => target.value.setHex(colour, THREE.LinearSRGBColorSpace);
  const cosine = (degrees: number) => Math.cos(THREE.MathUtils.degToRad(degrees));

  return {
    object,
    show({ gradient, sun, moon, stars, clouds, fog }) {
      uniforms.fogTop.value = Math.sin(THREE.MathUtils.degToRad(fog.height));
      set(uniforms.horizon, gradient.horizon);
      set(uniforms.middle, gradient.middle);
      set(uniforms.zenith, gradient.zenith);
      set(uniforms.sunColour, sun.colour);
      uniforms.sunWay.value.copy(skyward(sun.direction));
      uniforms.sunCosine.value = cosine(sun.radius);
      uniforms.sunVisibility.value = sun.visibility;
      set(uniforms.glowColour, sun.glow.colour);
      uniforms.glowStrength.value = sun.glow.strength;
      set(uniforms.moonColour, moon.colour);
      uniforms.moonWay.value.copy(skyward(moon.direction));
      uniforms.moonCosine.value = cosine(moon.radius);
      uniforms.moonVisibility.value = moon.visibility;
      uniforms.stars.value = stars;
      set(uniforms.cloudColour, clouds.colour);
      uniforms.cloudCover.value = clouds.cover;
      uniforms.cloudStrength.value = clouds.strength;
    },
  };
}
