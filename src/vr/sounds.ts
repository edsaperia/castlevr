// What is heard, from where it is.
import * as THREE from 'three';
import { effect, loop, LOOPS, rateOf } from '../sounds/effects';
import { DRAINS } from './clouds';
import { aww, blast, charging, crack, CRACKLE_RATE, fizz, found, giggle, oof, pop, pouring, round, spinUp, thump, tread, twinkle } from './crackle';
import { SPINS } from './foes';
import { METRES_PER_UNIT } from '../scale';

export type Sound = 'thunder' | 'pouring' | 'crack' | 'charging' | 'blast' | 'tread' | 'thump' | 'spinUp' | 'round' | 'fizz' | 'found' | 'pop' | 'twinkle' | 'rain' | 'wind' | 'oof 0' | 'oof 1' | 'oof 2' | 'aww 0' | 'aww 1' | 'aww 2' | 'giggle 0' | 'giggle 1' | 'giggle 2';

export function createSounds() {
  let audio: AudioContext | undefined;
  let out: AudioNode | undefined;
  const sounds = new Map<Sound, AudioBuffer>();
  const [ear, right, beside] = [new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Vector3()];
  return {
    wake() {
      audio ??= new AudioContext();
      void audio.resume();
      if (out) return;
      out = new DynamicsCompressorNode(audio);
      out.connect(audio.destination);
      const made: Record<Sound, Float32Array> = { thunder: effect('thunder', 0), pouring: pouring(DRAINS + 0.3), crack: crack(), charging: charging(), blast: blast(), tread: tread(), thump: thump(), spinUp: spinUp(SPINS + 0.2), round: round(), fizz: fizz(), found: found(), 'oof 0': oof(0), 'oof 1': oof(1), 'oof 2': oof(2), 'aww 0': aww(0), 'aww 1': aww(1), 'aww 2': aww(2), 'giggle 0': giggle(0), 'giggle 1': giggle(1), 'giggle 2': giggle(2), pop: pop(), twinkle: twinkle(), rain: loop('rain'), wind: loop('wind') };
      for (const [name, samples] of Object.entries(made) as [Sound, Float32Array][]) {
        const buffer = audio.createBuffer(1, samples.length, name === 'thunder' ? rateOf('thunder') : name === 'rain' || name === 'wind' ? LOOPS[name].rate : CRACKLE_RATE);
        buffer.getChannelData(0).set(samples);
        sounds.set(name, buffer);
      }
    },
    /** Stops them where they are, or lets them go on. */
    hush(isHushed: boolean) {
      void (isHushed ? audio?.suspend() : audio?.resume());
    },
    /** Where the player's head is, each picture. */
    listen(head: THREE.Object3D) {
      ear.setFromMatrixPosition(head.matrixWorld);
      right.setFromMatrixColumn(head.matrixWorld, 0).normalize();
    },
    /** It gives what stops it. With a place it is heard from there, and fainter the further off: how fast is told by the metres at which half is left, and a power. */
    play(name: Sound, gain: number, playbackRate = 1, at?: THREE.Vector3, [half, falls]: readonly [number, number] = [7, 1.3]): () => void {
      const buffer = sounds.get(name);
      if (!audio || !out || !buffer) return () => {};
      let pan = 0;
      if (at) {
        const far = beside.subVectors(at, ear).length() * METRES_PER_UNIT;
        gain /= 1 + (far / half) ** falls;
        pan = 0.85 * beside.normalize().dot(right);
      }
      const source = new AudioBufferSourceNode(audio, { buffer, playbackRate });
      const [clock, loud] = [audio, new GainNode(audio, { gain })];
      source.connect(new StereoPannerNode(audio, { pan })).connect(loud).connect(out);
      source.start();
      return () => { loud.gain.setTargetAtTime(0, clock.currentTime, 0.03); };
    },
    /** One that goes on and on, silent until it is told how loud to be and where. */
    goingOn(name: Sound) {
      let own: { gain: GainNode; pan: StereoPannerNode } | undefined;
      return (loud: number, at: THREE.Vector3) => {
        const buffer = sounds.get(name);
        if (!audio || !out || !buffer) return;
        if (!own) {
          own = { gain: new GainNode(audio, { gain: 0 }), pan: new StereoPannerNode(audio) };
          const source = new AudioBufferSourceNode(audio, { buffer, loop: true });
          source.connect(own.pan).connect(own.gain).connect(out);
          source.start();
        }
        own.gain.gain.setTargetAtTime(loud, audio.currentTime, 0.04);
        if (loud) own.pan.pan.setTargetAtTime(0.85 * beside.subVectors(at, ear).normalize().dot(right), audio.currentTime, 0.04);
      };
    },
  };
}
export type Sounds = ReturnType<typeof createSounds>;
