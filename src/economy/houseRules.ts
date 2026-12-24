/**
 * Default House Rules configuration, Play Money compliance disclaimer,
 * hand rankings reference, and concise table rules guide.
 */

import type { HandRankingGuideItem, HouseRuleGuideItem, HouseRulesConfig } from './types';

export const DEFAULT_HOUSE_RULES: HouseRulesConfig = {
  fourColorDeck: false,
  autoMuckEnabled: true,
  showHandStrengthBadge: true,
  straddleEnabled: false,
  runItTwiceEnabled: false,
};

export const PLAY_MONEY_DISCLAIMER_EN =
  'Suited Poker uses virtual Play Money chips only. There is no real-money gambling, no cash-out, and no in-app chip sales. Practice or success at social poker does not imply future success at real-money gambling.';

export const HAND_RANKINGS_GUIDE: readonly HandRankingGuideItem[] = [
  {
    rank: 1,
    label: 'Royal Flush',
    exampleCards: ['As', 'Ks', 'Qs', 'Js', 'Ts'],
    descriptionEn: 'Ace-high straight flush in a single suit.',
  },
  {
    rank: 2,
    label: 'Straight Flush',
    exampleCards: ['9h', '8h', '7h', '6h', '5h'],
    descriptionEn: 'Five consecutive cards of the same suit.',
  },
  {
    rank: 3,
    label: 'Four of a Kind',
    exampleCards: ['Qd', 'Qc', 'Qh', 'Qs', '7d'],
    descriptionEn: 'Four cards of the same rank plus one kicker.',
  },
  {
    rank: 4,
    label: 'Full House',
    exampleCards: ['Kd', 'Kc', 'Kh', '8s', '8d'],
    descriptionEn: 'Three cards of one rank paired with two of another.',
  },
  {
    rank: 5,
    label: 'Flush',
    exampleCards: ['Ac', 'Jc', '9c', '6c', '2c'],
    descriptionEn: 'Any five cards of the same suit, not in sequence.',
  },
  {
    rank: 6,
    label: 'Straight',
    exampleCards: ['8d', '7c', '6h', '5s', '4d'],
    descriptionEn: 'Five consecutive cards of mixed suits. Ace can play high or low.',
  },
  {
    rank: 7,
    label: 'Three of a Kind',
    exampleCards: ['Jc', 'Jd', 'Jh', '9s', '3c'],
    descriptionEn: 'Three cards of the same rank plus two kickers.',
  },
  {
    rank: 8,
    label: 'Two Pair',
    exampleCards: ['Tc', 'Td', '4h', '4s', 'Ah'],
    descriptionEn: 'Two distinct pairs plus the highest remaining kicker.',
  },
  {
    rank: 9,
    label: 'One Pair',
    exampleCards: ['As', 'Ad', 'Kc', '7h', '2s'],
    descriptionEn: 'Two cards of the same rank plus three kickers.',
  },
  {
    rank: 10,
    label: 'High Card',
    exampleCards: ['Ah', 'Jd', '9c', '5s', '3d'],
    descriptionEn: 'No made hand; highest card plays, followed by kickers in order.',
  },
];

export const HOUSE_RULES_GUIDE_ITEMS: readonly HouseRuleGuideItem[] = [
  {
    id: 'cash_games',
    titleEn: 'Cash Games',
    summaryEn:
      '0% rake on every pot. Blinds stay fixed for the room, and you may sit out, rebuy up to 100 BB, or leave between hands.',
  },
  {
    id: 'sit_and_go',
    titleEn: 'Sit & Go Tournaments',
    summaryEn:
      'Fixed starting stacks with escalating blind levels. Entry fees (0%–10% by room tier) are always shown clearly before registering. Top 1 pays in 2-max; top 2 pay in 3–6-max.',
  },
  {
    id: 'heads_up',
    titleEn: 'Heads-Up (2-Max)',
    summaryEn:
      'The dealer button posts the Small Blind and acts first preflop. Postflop, the Big Blind acts first on every street.',
  },
  {
    id: 'dead_button',
    titleEn: 'Dead Button',
    summaryEn:
      'In tournaments, when players are eliminated, the button and blinds follow standard TDA dead-button rules so no seat skips or double-posts unfairly.',
  },
  {
    id: 'short_all_in',
    titleEn: 'Short All-In',
    summaryEn:
      'An all-in bet smaller than a full minimum raise does not re-open betting for players who have already acted in the current round.',
  },
  {
    id: 'side_pots',
    titleEn: 'Side Pots',
    summaryEn:
      'When one or more players are all-in for different amounts, excess chips move into separate side pots contested only by players who matched them.',
  },
  {
    id: 'odd_chip',
    titleEn: 'Odd Chip Rule',
    summaryEn:
      'When a split pot cannot divide evenly, the indivisible odd chip(s) go clockwise starting from the first winning seat left of the dealer button.',
  },
  {
    id: 'offline_fair_play',
    titleEn: 'Offline Fair Play',
    summaryEn:
      'Every deck shuffle uses a fair Fisher–Yates algorithm with local cryptographic randomness. Hands and AI decisions are never rigged.',
  },
];
