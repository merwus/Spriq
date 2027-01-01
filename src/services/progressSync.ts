import type { AppDataState } from '../types';
import { getDefaultState, migrateState } from './store.ts';
import { fetchServerProgress, saveServerProgress, type AuthUser, type RemoteProgress } from './authApi.ts';

export type SyncStatus = 'loading' | 'ready' | 'pending' | 'offline' | 'conflict' | 'storage-full';
export const ACCOUNT_CACHE_PREFIX = 'spriq_account_progress_v1_';
export const accountCacheKey = (id: number) => ACCOUNT_CACHE_PREFIX + id;

interface Draft { state: AppDataState; revision: string | null; dirty: boolean }
function readDraft(id: number): Draft | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(accountCacheKey(id)) ?? 'null');
    if (!raw || typeof raw.dirty !== 'boolean' || !(raw.revision === null || typeof raw.revision === 'string') || !raw.state || typeof raw.state !== 'object') return null;
    return { state: migrateState(raw.state), revision: raw.revision, dirty: raw.dirty };
  } catch { return null; }
}

/** Per-account journal. No writes before a validated GET; at most one PUT in flight.
 * Conflicting sessions keep their own copies until the learner selects one. */
export class ProgressSession {
  private profile:AuthUser;
  get user(){return this.profile;}
  applyConfirmedIdentity(user:AuthUser){
    if(this.signal.signal.aborted||user.id!==this.profile.id)return false;
    this.profile=user;
    this.draft.state=this.identity(this.draft.state);
    this.persist();
    return true;
  }
  private report: (status: SyncStatus) => void;
  private signal = new AbortController();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing = false;
  private readSeq = 0;
  private canSend = false;
  private draft: Draft;
  private remote: RemoteProgress | null = null;
  constructor(user: AuthUser, report: (status: SyncStatus) => void) {
    this.profile = user; this.report = report;
    this.draft = readDraft(user.id) ?? { state: getDefaultState(), revision: null, dirty: false };
    this.draft.state = this.identity(this.draft.state);
  }
  private identity(raw: Partial<AppDataState>) {
    return { ...migrateState(raw), username: this.user.username, avatarColor: this.user.avatarColor };
  }
  private persist() {
    try { window.localStorage.setItem(accountCacheKey(this.user.id), JSON.stringify(this.draft)); return true; }
    catch { this.report('storage-full'); return false; }
  }
  async read(): Promise<AppDataState> {
    const seq = ++this.readSeq;
    this.canSend = false;
    this.report('loading');
    try {
      const remote = await fetchServerProgress(this.user.id, this.signal.signal);
      if (this.signal.signal.aborted || seq !== this.readSeq) return this.draft.state;
      this.remote = remote;
      const incoming = this.identity(remote.state ?? getDefaultState());
      if (this.draft.dirty && this.draft.revision !== remote.revision
          && JSON.stringify(this.draft.state) !== JSON.stringify(incoming)) {
        this.report('conflict'); return this.draft.state;
      }
      if (!this.draft.dirty || this.draft.revision !== remote.revision) {
        this.draft = { state: incoming, revision: remote.revision, dirty: false };
      }
      this.canSend = true;
      if (this.persist()) this.report(this.draft.dirty ? 'pending' : 'ready');
      if (this.draft.dirty) this.schedule();
    } catch { if (!this.signal.signal.aborted && seq === this.readSeq) this.report('offline'); }
    return this.draft.state;
  }
  update(state: AppDataState) {
    if (this.signal.signal.aborted || state === this.draft.state || JSON.stringify(state) === JSON.stringify(this.draft.state)) return;
    this.draft = { ...this.draft, state, dirty: true };
    const saved = this.persist();
    if (this.canSend) { if (saved) this.report('pending'); this.schedule(); }
  }
  resolve(useRemote: boolean): AppDataState {
    if (this.remote && !this.canSend) {
      this.draft = { state: useRemote ? this.identity(this.remote.state ?? getDefaultState()) : this.draft.state,
        revision: this.remote.revision, dirty: !useRemote };
      this.canSend = true;
      if (this.persist()) this.report(useRemote ? 'ready' : 'pending');
      if (!useRemote) this.schedule();
    }
    return this.draft.state;
  }
  private schedule() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, 600);
  }
  async flush() {
    if (this.writing || !this.canSend || !this.draft.dirty || this.signal.signal.aborted) return;
    this.writing = true;
    const sent = this.draft;
    try {
      const rev = await saveServerProgress(this.user.id, sent.state, sent.revision, this.signal.signal);
      if (this.signal.signal.aborted) return;
      this.draft = { ...this.draft, revision: rev, dirty: this.draft.state !== sent.state };
      if (this.persist()) this.report(this.draft.dirty ? 'pending' : 'ready');
      if (this.draft.dirty) this.schedule();
    } catch {
      if (!this.signal.signal.aborted) { this.canSend = false; this.report('offline'); }
    } finally { this.writing = false; }
  }
  close() {
    this.signal.abort();
    if (this.timer !== null) clearTimeout(this.timer);
  }
}
