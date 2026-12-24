import type { RngProvider } from '@engine/types';
import { CryptoRng } from './cryptoRng';

export const USERNAME_ADJECTIVES = [
  'bubbly',
  'amber',
  'quiet',
  'lucky',
  'velvet',
  'silver',
  'crisp',
  'calm',
  'bold',
  'golden',
  'cool',
  'keen',
  'steady',
  'swift',
  'warm',
  'bright',
  'misty',
  'cosmic',
  'sly',
  'sharp',
  'mellow',
  'plucky',
  'brisk',
  'tidy',
  'frosty',
  'cobalt',
  'crimson',
  'ember',
  'lunar',
  'astral',
  'vivid',
  'gentle',
] as const;

export const USERNAME_NOUNS = [
  'cosmos',
  'spade',
  'river',
  'falcon',
  'quartz',
  'orbit',
  'harbor',
  'cedar',
  'comet',
  'fox',
  'prism',
  'pine',
  'drift',
  'spark',
  'slate',
  'fin',
  'lumen',
  'mesa',
  'pearl',
  'raven',
  'ridge',
  'sage',
  'tide',
  'vault',
  'wren',
  'beacon',
  'clover',
  'delta',
  'flint',
  'grove',
  'index',
  'knoll',
] as const;

const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 20;
const FALLBACK_USERNAME = 'bubbly_cosmos';

/**
 * Generates a clean guest username in the format `adjective_noun` (e.g. `bubbly_cosmos`).
 */
export function generateGuestUsername(rng: RngProvider = new CryptoRng()): string {
  const adjective = USERNAME_ADJECTIVES[rng.nextInt(USERNAME_ADJECTIVES.length)] ?? 'bubbly';
  const noun = USERNAME_NOUNS[rng.nextInt(USERNAME_NOUNS.length)] ?? 'cosmos';
  return `${adjective}_${noun}`;
}

/**
 * Sanitizes a raw username string: lowercase, alphanumeric + underscore only,
 * collapsed underscores, trimmed edges, length clamped to 3..20 chars.
 */
export function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_USERNAME_LENGTH)
    .replace(/_+$/g, '');

  if (cleaned.length < MIN_USERNAME_LENGTH) {
    return FALLBACK_USERNAME;
  }

  return cleaned;
}
