import { Audio, type AVPlaybackSource } from 'expo-av';

export type AudioCue =
  'deal' | 'flip' | 'chip' | 'check' | 'fold' | 'raise' | 'all_in' | 'win' | 'reward';

interface SoundInstance {
  replayAsync(): Promise<unknown>;
  playAsync(): Promise<unknown>;
  stopAsync(): Promise<unknown>;
  unloadAsync(): Promise<unknown>;
  setVolumeAsync(volume: number): Promise<unknown>;
  setPositionAsync(positionMillis: number): Promise<unknown>;
  setRateAsync(rate: number, shouldCorrectPitch: boolean): Promise<unknown>;
}

interface CueConfig {
  poolSize: number;
  volume: number;
  rate: number;
  assetKey: 'deal' | 'flip' | 'chip' | 'check' | 'fold' | 'win' | 'reward';
}

const RAPID_POOL_SIZE = 4;

const CUE_CONFIG: Record<AudioCue, CueConfig> = {
  deal: { poolSize: RAPID_POOL_SIZE, volume: 0.72, rate: 1.0, assetKey: 'deal' },
  flip: { poolSize: RAPID_POOL_SIZE, volume: 0.78, rate: 1.0, assetKey: 'flip' },
  chip: { poolSize: RAPID_POOL_SIZE, volume: 0.8, rate: 1.0, assetKey: 'chip' },
  check: { poolSize: RAPID_POOL_SIZE, volume: 0.75, rate: 1.0, assetKey: 'check' },
  fold: { poolSize: 1, volume: 0.72, rate: 1.0, assetKey: 'fold' },
  raise: { poolSize: 1, volume: 0.88, rate: 1.15, assetKey: 'chip' },
  all_in: { poolSize: 1, volume: 1.0, rate: 0.85, assetKey: 'chip' },
  win: { poolSize: 1, volume: 0.92, rate: 1.0, assetKey: 'win' },
  reward: { poolSize: 1, volume: 0.92, rate: 1.0, assetKey: 'reward' },
};

const ALL_CUES: AudioCue[] = [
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

function defaultResolveAssetSource(assetKey: CueConfig['assetKey']): AVPlaybackSource | null {
  try {
    // Metro requires static string literals inside require() to bundle offline WAV assets.
    /* eslint-disable @typescript-eslint/no-require-imports */
    switch (assetKey) {
      case 'deal':
        return require('../assets/audio/deal.wav') as AVPlaybackSource;
      case 'flip':
        return require('../assets/audio/flip.wav') as AVPlaybackSource;
      case 'chip':
        return require('../assets/audio/chip.wav') as AVPlaybackSource;
      case 'check':
        return require('../assets/audio/check.wav') as AVPlaybackSource;
      case 'fold':
        return require('../assets/audio/fold.wav') as AVPlaybackSource;
      case 'win':
        return require('../assets/audio/win.wav') as AVPlaybackSource;
      case 'reward':
        return require('../assets/audio/reward.wav') as AVPlaybackSource;
    }
    /* eslint-enable @typescript-eslint/no-require-imports */
  } catch {
    return null;
  }
}

interface CuePool {
  sounds: SoundInstance[];
  cursor: number;
}

export class AudioService {
  private enabled = true;
  private preloaded = false;
  private preloadPromise: Promise<void> | null = null;
  private readonly pools = new Map<AudioCue, CuePool>();
  private readonly resolveSource: (assetKey: CueConfig['assetKey']) => AVPlaybackSource | null;

  constructor(
    resolveSource: (
      assetKey: CueConfig['assetKey'],
    ) => AVPlaybackSource | null = defaultResolveAssetSource,
  ) {
    this.resolveSource = resolveSource;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isPreloaded(): boolean {
    return this.preloaded;
  }

  async preload(): Promise<void> {
    if (this.preloaded) return;
    if (this.preloadPromise) return this.preloadPromise;

    this.preloadPromise = this.doPreload();
    try {
      await this.preloadPromise;
    } finally {
      this.preloadPromise = null;
    }
  }

  private async doPreload(): Promise<void> {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: false,
      });
    } catch {
      // Non-fatal in headless / test environments
    }

    await Promise.all(ALL_CUES.map((cue) => this.loadCuePool(cue)));
    this.preloaded = true;
  }

  private async loadCuePool(cue: AudioCue): Promise<void> {
    const config = CUE_CONFIG[cue];
    const source = this.resolveSource(config.assetKey);
    if (source === null) {
      return;
    }

    const sounds: SoundInstance[] = [];
    for (let i = 0; i < config.poolSize; i += 1) {
      try {
        const { sound } = await Audio.Sound.createAsync(source, {
          shouldPlay: false,
          volume: config.volume,
          rate: config.rate,
          shouldCorrectPitch: false,
        });
        sounds.push(sound as SoundInstance);
      } catch {
        // Skip failed instances gracefully
      }
    }

    if (sounds.length > 0) {
      this.pools.set(cue, { sounds, cursor: 0 });
    }
  }

  async play(cue: AudioCue): Promise<void> {
    if (!this.enabled) return;

    const pool = this.pools.get(cue);
    if (!pool || pool.sounds.length === 0) return;

    const sound = pool.sounds[pool.cursor];
    pool.cursor = (pool.cursor + 1) % pool.sounds.length;
    if (!sound) return;

    const config = CUE_CONFIG[cue];
    try {
      if (config.rate !== 1.0 && typeof sound.setRateAsync === 'function') {
        await sound.setRateAsync(config.rate, false);
      }
      if (typeof sound.setPositionAsync === 'function') {
        await sound.setPositionAsync(0);
      }
      await sound.replayAsync();
    } catch {
      // Never crash gameplay on audio failure
    }
  }

  async dispose(): Promise<void> {
    const allPools = Array.from(this.pools.values());
    this.pools.clear();
    this.preloaded = false;

    const unloadTasks: Promise<unknown>[] = [];
    for (const pool of allPools) {
      for (const sound of pool.sounds) {
        unloadTasks.push(Promise.resolve(sound.unloadAsync()).catch(() => undefined));
      }
    }
    await Promise.all(unloadTasks);
  }
}

export const audioService = new AudioService();
