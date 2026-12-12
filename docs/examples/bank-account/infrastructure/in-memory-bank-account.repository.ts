import { BankAccount } from '../domain/bank-account.js';
import { BankAccountRepository } from '../domain/bank-account.repository.js';
import { BankAccountId } from '../domain/bank-account-id.js';
import { InMemoryUnitOfWork } from './in-memory-unit-of-work.js';

export class InMemoryBankAccountRepository implements BankAccountRepository {
  private readonly store = new Map<string, BankAccount>();

  constructor(private readonly unitOfWork: InMemoryUnitOfWork = new InMemoryUnitOfWork()) {}

  async findById(id: BankAccountId): Promise<BankAccount | null> {
    return this.store.get(id.value) ?? null;
  }

  async save(account: BankAccount): Promise<void> {
    // Stored without its events, so the next command that loads it doesn't publish them again.
    const stored = BankAccount.reconstitute(account.id, account.owner, account.balance);
    this.unitOfWork.enlist(() => this.store.set(account.id.value, stored));
  }

  async deleteById(id: BankAccountId): Promise<void> {
    this.unitOfWork.enlist(() => this.store.delete(id.value));
  }
}
