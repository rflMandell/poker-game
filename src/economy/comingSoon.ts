/**
 * Teaser entries displayed with a non-intrusive "Coming soon!" badge in Lobby / Play.
 */

import type { ComingSoonFeature } from './types';

export const COMING_SOON_FEATURES: readonly ComingSoonFeature[] = [
  {
    id: 'omaha_plo',
    titleEn: 'Omaha (PLO)',
    subtitleEn: 'Four hole cards, pot-limit action, and big-pot draws.',
    badgeEn: 'Coming soon!',
  },
  {
    id: 'short_deck',
    titleEn: 'Short Deck',
    subtitleEn: '36-card 6+ Hold’em where flushes beat full houses.',
    badgeEn: 'Coming soon!',
  },
  {
    id: 'spin_and_go',
    titleEn: 'Spin & Go',
    subtitleEn: 'Fast 3-max turbo tournaments with randomized prize multipliers.',
    badgeEn: 'Coming soon!',
  },
  {
    id: 'private_tables',
    titleEn: 'Private Tables',
    subtitleEn: 'Create custom blinds and invite friends to your own table.',
    badgeEn: 'Coming soon!',
  },
  {
    id: 'online_multiplayer',
    titleEn: 'Online Multiplayer',
    subtitleEn: 'Real-time play-money tables against players worldwide.',
    badgeEn: 'Coming soon!',
  },
];
