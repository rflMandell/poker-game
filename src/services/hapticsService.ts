import * as Haptics from 'expo-haptics';

async function safely(fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch {
    // Graceful no-op on unsupported platforms or simulators
  }
}

export class HapticsService {
  private enabled = true;

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  deal(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  }

  chipSlide(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  }

  checkTap(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.selectionAsync());
  }

  fold(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft));
  }

  raiseConfirm(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  }

  allIn(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  }

  winPot(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  }

  turnAlert(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
  }

  rewardClaim(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  }

  sliderDetent(): void {
    if (!this.enabled) return;
    void safely(() => Haptics.selectionAsync());
  }
}

export const hapticsService = new HapticsService();
