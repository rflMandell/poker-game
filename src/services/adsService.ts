export type RewardedAdUnavailableReason = 'offline' | 'sdk_not_configured' | 'load_failed';

export type RewardedAdResult =
  | { status: 'rewarded'; provider: string }
  | { status: 'dismissed' }
  | { status: 'unavailable'; reason: RewardedAdUnavailableReason };

export interface RewardedAdProvider {
  isAvailable(): boolean;
  showRewardedAd(): Promise<RewardedAdResult>;
}

const unconfiguredProvider: RewardedAdProvider = {
  isAvailable: () => false,
  showRewardedAd: async () => ({ status: 'unavailable', reason: 'sdk_not_configured' }),
};

export class RewardedAdService {
  private provider: RewardedAdProvider;

  constructor(provider: RewardedAdProvider = unconfiguredProvider) {
    this.provider = provider;
  }

  setProvider(provider: RewardedAdProvider | null): void {
    this.provider = provider ?? unconfiguredProvider;
  }

  isAvailable(): boolean {
    try {
      return this.provider.isAvailable();
    } catch {
      return false;
    }
  }

  async showRewardedAd(): Promise<RewardedAdResult> {
    if (!this.isAvailable()) {
      try {
        const probe = await this.provider.showRewardedAd();
        return probe.status === 'unavailable'
          ? probe
          : { status: 'unavailable', reason: 'offline' };
      } catch {
        return { status: 'unavailable', reason: 'load_failed' };
      }
    }

    try {
      return await this.provider.showRewardedAd();
    } catch {
      return { status: 'unavailable', reason: 'load_failed' };
    }
  }
}

export const adsService = new RewardedAdService();
