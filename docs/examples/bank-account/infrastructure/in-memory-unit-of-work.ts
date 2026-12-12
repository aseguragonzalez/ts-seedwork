import { AsyncLocalStorage } from 'node:async_hooks';

import { UnitOfWork } from '@aseguragonzalez/ts-seedwork';

type Session = { staged: Array<() => void> | null };

/**
 * Stand-in for a database transaction, so the example runs the full documented command bus stack.
 * A real unit of work wraps the driver's transaction, and its repositories and outbox writers write
 * through the session it opens; that part depends on each project's database and driver.
 *
 * Like a real one, it keeps its session in the async context: `run()` opens a scope per dispatch (the
 * composition root's `.use(...)` step), so concurrent commands never share staged writes. Writes enlisted
 * while a session is open are applied on `commit()` and dropped on `rollback()`. Outside a session (e.g. a
 * handler test without the bus) they apply immediately.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  private readonly storage = new AsyncLocalStorage<Session>();

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.storage.run({ staged: null }, work);
  }

  async createSession(): Promise<void> {
    this.scope().staged = [];
  }

  enlist(write: () => void): void {
    const staged = this.storage.getStore()?.staged;
    if (staged) {
      staged.push(write);
    } else {
      write();
    }
  }

  async commit(): Promise<void> {
    const session = this.scope();
    const writes = session.staged ?? [];
    session.staged = null;
    for (const write of writes) {
      write();
    }
  }

  async rollback(): Promise<void> {
    this.scope().staged = null;
  }

  private scope(): Session {
    const session = this.storage.getStore();
    if (!session) {
      throw new Error('InMemoryUnitOfWork used outside of run()');
    }
    return session;
  }
}
