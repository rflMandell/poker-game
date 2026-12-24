export function openDatabaseSync(_name: string): never {
  throw new Error('expo-sqlite native module is unavailable in Node test environment');
}
