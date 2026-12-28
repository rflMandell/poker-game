import { Platform } from 'react-native';
import type { CloudProvider } from '@storage/types';
import { AndroidCloudAdapter } from './androidCloudAdapter';
import {
  resolveCloudConflict,
  signCloudPayload,
  verifyPayloadChecksum,
} from './conflictResolver';
import { IosCloudAdapter } from './iosCloudAdapter';
import type {
  BalanceConflictInfo,
  CloudSavePayload,
  CloudSignInResult,
  CloudSyncAdapter,
  ResolveConflictOptions,
  SyncRunResult,
  SyncStatus,
} from './types';

export interface CloudLinkResult extends CloudSignInResult {
  provider?: CloudProvider;
}

export class CloudSyncManager {
  private adapter: CloudSyncAdapter | null = null;
  private status: SyncStatus = 'unlinked';

  setAdapter(adapter: CloudSyncAdapter | null): void {
    this.adapter = adapter;
    if (!adapter) {
      this.status = 'unlinked';
    } else if (this.status === 'unlinked') {
      this.status = 'idle';
    }
  }

  getAdapter(): CloudSyncAdapter | null {
    return this.adapter;
  }

  getDefaultAdapterForPlatform(os: string = Platform.OS): CloudSyncAdapter | null {
    if (os === 'ios') {
      return new IosCloudAdapter();
    }
    if (os === 'android') {
      return new AndroidCloudAdapter();
    }
    return null;
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  async linkAccount(): Promise<CloudLinkResult> {
    if (!this.adapter) {
      this.status = 'unlinked';
      return { ok: false, error: 'No cloud sync adapter configured.' };
    }

    if (!this.adapter.isAvailable()) {
      this.status = 'unlinked';
      return { ok: false, error: 'Cloud sync is unavailable on this device.' };
    }

    try {
      const signIn = await this.adapter.signInSilently();
      if (!signIn.ok) {
        this.status = 'error';
        return { ok: false, provider: this.adapter.provider, error: signIn.error };
      }
      this.status = 'idle';
      return {
        ok: true,
        provider: this.adapter.provider,
        playerId: signIn.playerId,
      };
    } catch (error) {
      this.status = 'error';
      return {
        ok: false,
        provider: this.adapter.provider,
        error: error instanceof Error ? error.message : 'Silent sign-in failed.',
      };
    }
  }

  async syncNow(
    localPayload: CloudSavePayload,
    options?: ResolveConflictOptions,
  ): Promise<SyncRunResult> {
    if (!this.adapter || !this.adapter.isAvailable()) {
      this.status = 'unlinked';
      return { status: 'unlinked', error: 'Cloud sync is unavailable or not linked.' };
    }

    this.status = 'syncing';

    try {
      const remote = await this.adapter.pullSnapshot();

      if (remote === null) {
        const { payloadChecksum: _ignored, ...unsignedLocal } = localPayload;
        const outbound = signCloudPayload({
          ...unsignedLocal,
          cloudProvider: this.adapter.provider,
        });
        const pushRes = await this.adapter.pushSnapshot(outbound);
        if (!pushRes.ok) {
          this.status = 'error';
          return {
            status: 'error',
            error: pushRes.error ?? 'Failed to push initial cloud snapshot.',
          };
        }
        this.status = 'synced';
        return { status: 'synced', mergedPayload: outbound };
      }

      if (!verifyPayloadChecksum(remote)) {
        this.status = 'error';
        return {
          status: 'error',
          error: 'Remote cloud snapshot failed SHA-256 checksum verification.',
        };
      }

      const resolution = resolveCloudConflict(localPayload, remote, options);

      const shouldPush = resolution.merged.payloadChecksum !== remote.payloadChecksum;
      if (shouldPush) {
        const pushRes = await this.adapter.pushSnapshot(resolution.merged);
        if (!pushRes.ok) {
          this.status = 'error';
          return {
            status: 'error',
            mergedPayload: resolution.merged,
            resolution,
            error: pushRes.error ?? 'Failed to push merged cloud snapshot.',
          };
        }
      }

      if (resolution.pendingBalanceConflict !== null) {
        this.status = 'conflict';
        return {
          status: 'conflict',
          mergedPayload: resolution.merged,
          resolution,
        };
      }

      this.status = 'synced';
      return {
        status: 'synced',
        mergedPayload: resolution.merged,
        resolution,
      };
    } catch (error) {
      this.status = 'error';
      return {
        status: 'error',
        error: error instanceof Error ? error.message : 'Cloud sync failed.',
      };
    }
  }

  async resolveBalanceConflict(
    choice: 'local' | 'remote',
    pending: BalanceConflictInfo,
    mergedPayload: CloudSavePayload,
    now?: number,
  ): Promise<SyncRunResult> {
    const chosenBalance = choice === 'local' ? pending.localBalance : pending.remoteBalance;
    const { payloadChecksum: _ignored, ...unsigned } = mergedPayload;

    const updated = signCloudPayload({
      ...unsigned,
      syncCounter: mergedPayload.syncCounter + 1,
      updatedAt:
        now ??
        Math.max(
          mergedPayload.updatedAt,
          pending.localUpdatedAt,
          pending.remoteUpdatedAt,
          Date.now(),
        ),
      profile: {
        ...unsigned.profile,
        chipBalance: Math.max(0, chosenBalance),
      },
    });

    if (this.adapter && this.adapter.isAvailable()) {
      try {
        const pushRes = await this.adapter.pushSnapshot(updated);
        if (!pushRes.ok) {
          this.status = 'error';
          return {
            status: 'error',
            mergedPayload: updated,
            error: pushRes.error ?? 'Failed to push resolved balance snapshot.',
          };
        }
      } catch (error) {
        this.status = 'error';
        return {
          status: 'error',
          mergedPayload: updated,
          error: error instanceof Error ? error.message : 'Failed to push resolved balance snapshot.',
        };
      }
    }

    this.status = 'synced';
    return {
      status: 'synced',
      mergedPayload: updated,
    };
  }

  unlinkAccount(): void {
    this.adapter = null;
    this.status = 'unlinked';
  }
}

export const cloudSyncManager = new CloudSyncManager();
