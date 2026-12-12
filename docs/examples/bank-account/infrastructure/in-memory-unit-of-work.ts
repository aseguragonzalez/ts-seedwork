import { UnitOfWork } from '@aseguragonzalez/ts-seedwork';

/**
 * Stand-in for a database transaction, so the example runs the full documented command bus stack.
 * A real unit of work wraps the driver's transaction, and its repositories and outbox writers write
 * through the session it opens; that part depends on each project's database and driver.
 *
 * Writes enlisted while a session is open are applied on `commit()` and dropped on `rollback()`.
 * Outside a session (e.g. a handler test without the bus) they apply immediately.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  private staged: Array<() => void> | null = null;

  async createSession(): Promise<void> {
    this.staged = [];
  }

  enlist(write: () => void): void {
    if (this.staged) {
      this.staged.push(write);
    } else {
      write();
    }
  }

  async commit(): Promise<void> {
    const writes = this.staged ?? [];
    this.staged = null;
    for (const write of writes) {
      write();
    }
  }

  async rollback(): Promise<void> {
    this.staged = null;
  }
}
