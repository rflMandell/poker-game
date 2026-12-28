import type { CloudProvider } from '@storage/types';
import type {
  CloudPushResult,
  CloudSavePayload,
  CloudSignInResult,
  CloudSyncAdapter,
} from './types';

export const DEFAULT_ANDROID_SNAPSHOT_NAME = 'suited_poker_save_v1';
const SNAPSHOT_DESCRIPTION = 'Suited Poker Play Money Cloud Save';

/**
 * Native bridge contract targeting Google Play Games Services v2
 * (Saved Games / Snapshots API).
 */
export interface AndroidPlayGamesBridge {
  isAvailable(): boolean;
  signInSilently(): Promise<{
    authenticated: boolean;
    playerId?: string;
    error?: string;
  }>;
  loadSnapshot(snapshotName: string): Promise<string | null>;
  saveSnapshot(snapshotName: string, serialized: string, description: string): Promise<void>;
}

function isCloudSavePayloadShape(value: unknown): value is CloudSavePayload {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<CloudSavePayload>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.playerId === 'string' &&
    typeof candidate.syncCounter === 'number' &&
    typeof candidate.updatedAt === 'number' &&
    typeof candidate.payloadChecksum === 'string' &&
    Boolean(candidate.profile) &&
    Boolean(candidate.progression) &&
    Boolean(candidate.economyMarkers)
  );
}

export class AndroidCloudAdapter implements CloudSyncAdapter {
  readonly provider: CloudProvider = 'google_play_games';
  private bridge: AndroidPlayGamesBridge | null;
  private readonly snapshotName: string;

  constructor(
    bridge: AndroidPlayGamesBridge | null = null,
    snapshotName: string = DEFAULT_ANDROID_SNAPSHOT_NAME,
  ) {
    this.bridge = bridge;
    this.snapshotName = snapshotName;
  }

  setBridge(bridge: AndroidPlayGamesBridge | null): void {
    this.bridge = bridge;
  }

  isAvailable(): boolean {
    if (!this.bridge) {
      return false;
    }
    try {
      return this.bridge.isAvailable();
    } catch {
      return false;
    }
  }

  async signInSilently(): Promise<CloudSignInResult> {
    if (!this.bridge || !this.isAvailable()) {
      return { ok: false, error: 'Google Play Games Services bridge is not configured.' };
    }

    try {
      const result = await this.bridge.signInSilently();
      if (!result.authenticated) {
        return { ok: false, error: result.error ?? 'Google Play Games sign-in declined.' };
      }
      return { ok: true, playerId: result.playerId };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Google Play Games sign-in failed.',
      };
    }
  }

  async pullSnapshot(): Promise<CloudSavePayload | null> {
    if (!this.bridge || !this.isAvailable()) {
      return null;
    }

    try {
      const raw = await this.bridge.loadSnapshot(this.snapshotName);
      if (!raw) {
        return null;
      }
      const parsed: unknown = JSON.parse(raw);
      return isCloudSavePayloadShape(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async pushSnapshot(payload: CloudSavePayload): Promise<CloudPushResult> {
    if (!this.bridge || !this.isAvailable()) {
      return { ok: false, error: 'Google Play Games Services bridge is not configured.' };
    }

    try {
      await this.bridge.saveSnapshot(
        this.snapshotName,
        JSON.stringify(payload),
        SNAPSHOT_DESCRIPTION,
      );
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to save Google Play Games snapshot.',
      };
    }
  }
}
