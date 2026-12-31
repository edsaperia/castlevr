// Makes sections on a thread of its own, so that the picture never waits for one.
import { paintSheet } from './pictures';
import { packSpots } from '../maze/walking';
import { makeSection, type Lot, type Spans } from './make';
import type { Order } from './section';
import { HOUSE_STONED, type HousePictures } from './houseSets';
import { stoneOf } from '../materials/houseStone';
import { surfacePicture, tilingSurface } from '../materials/library';
import type { HouseName } from '../houses';

const thread = self as unknown as { onmessage: ((event: MessageEvent<{ order: Order; spans: Spans; run: number } | { house: HouseName; seed: number } | { camo: Uint8Array }>) => void) | null; postMessage(message: unknown, handedOver: Transferable[]): void };
thread.onmessage = ({ data }) => {
  if ('camo' in data) {
    const sheet = paintSheet(data.camo);
    thread.postMessage(sheet, [sheet.buffer]);
    return;
  }
  if ('house' in data) {
    const pictures: HousePictures = HOUSE_STONED.map((name) => [name, surfacePicture(tilingSurface(name, data.seed, stoneOf(data.house)))]);
    thread.postMessage({ house: data.house, pictures }, pictures.flatMap(([, { colour, facing, tones }]) => [colour.buffer, facing.buffer, ...(tones ? [tones.patterns.buffer] : [])] as ArrayBuffer[]));
    return;
  }
  const { order, spans, run } = data;
  const made = makeSection(order, spans);
  const handedOver = (lot: Lot) => [lot.index.buffer, ...lot.attributes.map(({ array }) => array.buffer)] as ArrayBuffer[];
  const packed = packSpots(made.spots);
  thread.postMessage({ made: { ...made, spots: [], packed }, run }, [...new Set([...made.lots, made.shadow].flatMap(handedOver)), packed.at.buffer, packed.starts.buffer, packed.next.buffer] as ArrayBuffer[]);
};
