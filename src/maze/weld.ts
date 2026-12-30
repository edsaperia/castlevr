// Joins corners that are the same, so that a graphics chip works each of them out once and not once for every triangle at it.
import * as THREE from 'three';

/** How finely each attribute is told apart, in steps to a unit. */
const FINE: Readonly<Record<string, number>> = { position: 4096, normal: 100, uv: 4096, shade: 255 };

export function weld(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const names = Object.keys(geometry.attributes);
  const { count } = geometry.attributes.position;
  const sources = names.map((name) => geometry.attributes[name] as THREE.BufferAttribute);
  const wide = sources.reduce((sum, { itemSize }) => sum + itemSize, 0);
  const keys = new Int32Array(count * wide);
  let from = 0;
  sources.forEach(({ array, itemSize, normalized }, n) => {
    const fine = normalized ? 1 : FINE[names[n]] ?? 4096;
    for (let k = 0; k < count; k++) for (let i = 0; i < itemSize; i++) keys[k * wide + from + i] = Math.round(array[k * itemSize + i] * fine);
    from += itemSize;
  });
  const size = 2 ** Math.ceil(Math.log2(count * 2 + 1));
  const table = new Int32Array(size).fill(-1);
  const firsts: number[] = [];
  const index = new Uint32Array(count);
  for (let k = 0; k < count; k++) {
    let hash = 0;
    for (let i = 0; i < wide; i++) hash = Math.imul(hash ^ keys[k * wide + i], 0x9e3779b1) ^ (hash >>> 15);
    for (let at = (hash >>> 0) % size; ; at = (at + 1) % size) {
      const other = table[at];
      if (other < 0) {
        table[at] = firsts.length;
        index[k] = firsts.length;
        firsts.push(k);
        break;
      }
      const same = firsts[other];
      let i = 0;
      while (i < wide && keys[k * wide + i] === keys[same * wide + i]) i++;
      if (i === wide) {
        index[k] = other;
        break;
      }
    }
  }
  const welded = new THREE.BufferGeometry();
  sources.forEach(({ array, itemSize, normalized }, n) => {
    const own = new (array.constructor as Float32ArrayConstructor)(firsts.length * itemSize);
    firsts.forEach((k, to) => { for (let i = 0; i < itemSize; i++) own[to * itemSize + i] = array[k * itemSize + i]; });
    welded.setAttribute(names[n], new THREE.BufferAttribute(own, itemSize, normalized));
  });
  welded.setIndex(new THREE.BufferAttribute(firsts.length < 65536 ? new Uint16Array(index) : index, 1));
  return welded;
}
