import nodeCrypto from 'node:crypto';

export function getRandomValues<T extends ArrayBufferView>(array: T): T {
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  nodeCrypto.randomFillSync(bytes);
  return array;
}

export function randomUUID(): string {
  return nodeCrypto.randomUUID();
}
