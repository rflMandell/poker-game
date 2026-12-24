import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import {
  AudioService,
  CryptoRng,
  HapticsService,
  RewardedAdService,
  USERNAME_ADJECTIVES,
  USERNAME_NOUNS,
  createCryptoUuid,
  generateGuestUsername,
  sanitizeUsername,
  type AudioCue,
  type RewardedAdProvider,
} from '../index';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('usernameGenerator', () => {
  it('includes bubbly and cosmos in curated lists and generates adjective_noun', () => {
    expect(USERNAME_ADJECTIVES).toContain('bubbly');
    expect(USERNAME_NOUNS).toContain('cosmos');

    const deterministic = generateGuestUsername({ nextInt: () => 0 });
    expect(deterministic).toBe('bubbly_cosmos');

    const generated = generateGuestUsername();
    expect(generated).toMatch(/^[a-z]+_[a-z]+$/);
  });

  it('sanitizes raw usernames safely', () => {
    expect(sanitizeUsername('  Bubbly!! Cosmos  ')).toBe('bubbly_cosmos');
    expect(sanitizeUsername('___Player--99___')).toBe('player_99');
    expect(sanitizeUsername('ab')).toBe('bubbly_cosmos');
    expect(sanitizeUsername('!!!')).toBe('bubbly_cosmos');
    expect(sanitizeUsername('a'.repeat(30))).toHaveLength(20);
  });
});

describe('CryptoRng', () => {
  it('validates maxExclusive bounds and returns values in [0, maxExclusive - 1]', () => {
    const rng = new CryptoRng();

    expect(() => rng.nextInt(0)).toThrow(RangeError);
    expect(() => rng.nextInt(-5)).toThrow(RangeError);
    expect(() => rng.nextInt(1.5)).toThrow(RangeError);
    expect(rng.nextInt(1)).toBe(0);

    const counts = [0, 0, 0, 0];
    const samples = 4000;
    for (let i = 0; i < samples; i += 1) {
      const value = rng.nextInt(4);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(4);
      counts[value] = (counts[value] ?? 0) + 1;
    }

    // Loose sanity bound around expected 1000 per bucket
    for (const count of counts) {
      expect(count).toBeGreaterThan(800);
      expect(count).toBeLessThan(1200);
    }
  });

  it('creates valid UUID v4 strings', () => {
    const uuid1 = createCryptoUuid();
    const uuid2 = createCryptoUuid();
    expect(uuid1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(uuid1).not.toBe(uuid2);
  });
});

describe('AudioService', () => {
  it('preloads 4-instance pools for rapid cues, honors mute state, plays pitch-adjusted cues, and disposes', async () => {
    const createAsyncSpy = vi.spyOn(Audio.Sound, 'createAsync');
    const setAudioModeSpy = vi.spyOn(Audio, 'setAudioModeAsync');
    const service = new AudioService((assetKey) => ({ uri: `mock://${assetKey}.wav` }));

    await service.preload();
    expect(service.isPreloaded()).toBe(true);
    expect(setAudioModeSpy).toHaveBeenCalledTimes(1);
    // 4 rapid cues * 4 instances + 5 single cues * 1 instance = 21
    expect(createAsyncSpy).toHaveBeenCalledTimes(21);

    const replaySpy = vi.fn(async () => undefined);
    const setRateSpy = vi.fn(async () => undefined);
    const setPositionSpy = vi.fn(async () => undefined);
    const unloadSpy = vi.fn(async () => undefined);
    createAsyncSpy.mockImplementation(
      async () =>
        ({
          sound: {
            replayAsync: replaySpy,
            playAsync: async () => undefined,
            stopAsync: async () => undefined,
            unloadAsync: unloadSpy,
            setVolumeAsync: async () => undefined,
            setPositionAsync: setPositionSpy,
            setRateAsync: setRateSpy,
          },
          status: { isLoaded: true },
        }) as never,
    );

    const spiedService = new AudioService((assetKey) => ({ uri: `mock://${assetKey}.wav` }));
    await spiedService.preload();

    const cues: AudioCue[] = [
      'deal',
      'flip',
      'chip',
      'check',
      'fold',
      'raise',
      'all_in',
      'win',
      'reward',
    ];
    for (const cue of cues) {
      await expect(spiedService.play(cue)).resolves.toBeUndefined();
    }
    expect(replaySpy).toHaveBeenCalledTimes(cues.length);
    expect(setRateSpy).toHaveBeenCalledWith(1.15, false);
    expect(setRateSpy).toHaveBeenCalledWith(0.85, false);

    // Muted playback must not replay
    spiedService.setEnabled(false);
    expect(spiedService.isEnabled()).toBe(false);
    await spiedService.play('deal');
    expect(replaySpy).toHaveBeenCalledTimes(cues.length);

    spiedService.setEnabled(true);
    expect(spiedService.isEnabled()).toBe(true);

    await spiedService.dispose();
    expect(spiedService.isPreloaded()).toBe(false);
    expect(unloadSpy).toHaveBeenCalledTimes(21);
    await service.dispose();
  });
});

describe('HapticsService', () => {
  it('gates all semantic triggers when disabled and dispatches when enabled', () => {
    const impactSpy = vi.spyOn(Haptics, 'impactAsync');
    const notifySpy = vi.spyOn(Haptics, 'notificationAsync');
    const selectSpy = vi.spyOn(Haptics, 'selectionAsync');

    const service = new HapticsService();
    service.setEnabled(false);
    expect(service.isEnabled()).toBe(false);

    service.deal();
    service.chipSlide();
    service.checkTap();
    service.fold();
    service.raiseConfirm();
    service.allIn();
    service.winPot();
    service.turnAlert();
    service.rewardClaim();
    service.sliderDetent();

    expect(impactSpy).not.toHaveBeenCalled();
    expect(notifySpy).not.toHaveBeenCalled();
    expect(selectSpy).not.toHaveBeenCalled();

    service.setEnabled(true);
    service.deal();
    service.chipSlide();
    service.checkTap();
    service.fold();
    service.raiseConfirm();
    service.allIn();
    service.winPot();
    service.turnAlert();
    service.rewardClaim();
    service.sliderDetent();

    expect(impactSpy).toHaveBeenCalledTimes(5);
    expect(notifySpy).toHaveBeenCalledTimes(3);
    expect(selectSpy).toHaveBeenCalledTimes(2);
  });
});

describe('RewardedAdService', () => {
  it('falls back gracefully when unconfigured/offline', async () => {
    const service = new RewardedAdService();
    expect(service.isAvailable()).toBe(false);
    await expect(service.showRewardedAd()).resolves.toEqual({
      status: 'unavailable',
      reason: 'sdk_not_configured',
    });
  });

  it('supports injected mock reward providers and catches errors cleanly', async () => {
    const mockProvider: RewardedAdProvider = {
      isAvailable: () => true,
      showRewardedAd: async () => ({ status: 'rewarded', provider: 'mock_admob' }),
    };

    const service = new RewardedAdService(mockProvider);
    expect(service.isAvailable()).toBe(true);
    await expect(service.showRewardedAd()).resolves.toEqual({
      status: 'rewarded',
      provider: 'mock_admob',
    });

    service.setProvider({
      isAvailable: () => true,
      showRewardedAd: async () => ({ status: 'dismissed' }),
    });
    await expect(service.showRewardedAd()).resolves.toEqual({ status: 'dismissed' });

    service.setProvider({
      isAvailable: () => true,
      showRewardedAd: async () => {
        throw new Error('network error');
      },
    });
    await expect(service.showRewardedAd()).resolves.toEqual({
      status: 'unavailable',
      reason: 'load_failed',
    });
  });
});
