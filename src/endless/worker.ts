// Makes sections on a thread of its own, so that the picture never waits for one.
import { paintSheet } from './pictures';
import { makeSection, type Lot, type Spans } from './make';
import type { Order } from './section';

const thread = self as unknown as { onmessage: ((event: MessageEvent<{ order: Order; spans: Spans; run: number } | 'paint'>) => void) | null; postMessage(message: unknown, handedOver: Transferable[]): void };
thread.onmessage = ({ data }) => {
  if (data === 'paint') {
    const sheet = paintSheet();
    thread.postMessage(sheet, [sheet.buffer]);
    return;
  }
  const { order, spans, run } = data;
  const made = makeSection(order, spans);
  const handedOver = (lot: Lot) => [lot.index.buffer, ...lot.attributes.map(({ array }) => array.buffer)] as ArrayBuffer[];
  thread.postMessage({ made, run }, [...new Set([...made.lots, made.shadow].flatMap(handedOver))]);
};
