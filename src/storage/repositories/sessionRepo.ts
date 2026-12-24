import type { StorageBackend } from '../sqliteClient';
import type {
  CompleteSessionPatch,
  CreateSessionInput,
  GameSessionRecord,
  HandHistorySummaryRecord,
  UpdateSessionPatch,
} from '../types';

export interface SessionRepository {
  createSession(input: CreateSessionInput): GameSessionRecord;
  updateSession(sessionId: string, patch: UpdateSessionPatch): GameSessionRecord;
  completeSession(sessionId: string, patch: CompleteSessionPatch): GameSessionRecord;
  recordHandHistorySummary(summary: HandHistorySummaryRecord): HandHistorySummaryRecord;
  listRecentHands(limit?: number): HandHistorySummaryRecord[];
  listRecentSessions(limit?: number): GameSessionRecord[];
}

export function createSessionRepository(backend: StorageBackend): SessionRepository {
  return {
    createSession: (input) => backend.createSession(input),
    updateSession: (sessionId, patch) => backend.updateSession(sessionId, patch),
    completeSession: (sessionId, patch) => backend.completeSession(sessionId, patch),
    recordHandHistorySummary: (summary) => backend.recordHandHistorySummary(summary),
    listRecentHands: (limit = 50) => backend.listRecentHands(limit),
    listRecentSessions: (limit = 20) => backend.listRecentSessions(limit),
  };
}
