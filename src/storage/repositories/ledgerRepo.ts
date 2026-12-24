import type { StorageBackend } from '../sqliteClient';
import type { ApplyWalletTxInput, PlayerProfileRecord, WalletTransactionRecord } from '../types';

export interface LedgerRepository {
  applyWalletTransaction(input: ApplyWalletTxInput): {
    profile: PlayerProfileRecord;
    transaction: WalletTransactionRecord;
  };
  listRecentTransactions(limit?: number): WalletTransactionRecord[];
}

export function createLedgerRepository(backend: StorageBackend): LedgerRepository {
  return {
    applyWalletTransaction: (input) => backend.applyWalletTransaction(input),
    listRecentTransactions: (limit = 30) => backend.listRecentTransactions(limit),
  };
}
