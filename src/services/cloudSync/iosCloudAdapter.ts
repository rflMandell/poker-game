import type { CloudProvider } from '@storage/types';
import type {
  CloudPushResult,
  CloudSavePayload,
  CloudSignInResult,
  CloudSyncAdapter,
} from './types';

/**
 * Native bridge contract targeting Apple Game Center (GKLocalPlayer)
 * and iCloud (NSUbiquitousKeyValueStore / CloudKit).
 */
export interface IosCloudNativeBridge {
  isAvailable(): boolean;
  authenticateGameCenter(): Promise<{
    authenticated: boolean;
    playerId?: string;
    error?: string;
  }>;
  readKeyValueSnapshot(): Promise<string | null>;
  writeKeyValueSnapshot(serialized: string): Promise<void>;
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

export class IosCloudAdapter implements CloudSyncAdapter {
  readonly provider: CloudProvider = 'apple_icloud';
  private bridge: IosCloudNativeBridge | null;

  constructor(bridge: IosCloudNativeBridge | null = null) {
    this.bridge = bridge;
  }

  setBridge(bridge: IosCloudNativeBridge | null): void {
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
      return { ok: false, error: 'Apple Game Center / iCloud bridge is not configured.' };
    }

    try {
      const result = await this.bridge.authenticateGameCenter();
      if (!result.authenticated) {
        return { ok: false, error: result.error ?? 'Game Center authentication declined.' };
      }
      return { ok: true, playerId: result.playerId };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Game Center authentication failed.',
      };
    }
  }

  async pullSnapshot(): Promise<CloudSavePayload | null> {
    if (!this.bridge || !this.isAvailable()) {
      return null;
    }

    try {
      const raw = await this.bridge.readKeyValueSnapshot();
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
      return { ok: false, error: 'Apple Game Center / iCloud bridge is not configured.' };
    }

    try {
      await this.bridge.writeKeyValueSnapshot(JSON.stringify(payload));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to write iCloud snapshot.',
      };
    }
  }
}
