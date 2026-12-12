import { AggregateRoot, TypedDomainEvent } from '@aseguragonzalez/ts-seedwork';

import { BankAccountId } from './bank-account-id.js';
import { InsufficientFundsError } from './errors/insufficient-funds.error.js';
import { InvalidOwnerError } from './errors/invalid-owner.error.js';
import { AccountOpened } from './events/account-opened.js';
import { MoneyDeposited } from './events/money-deposited.js';
import { MoneyWithdrawn } from './events/money-withdrawn.js';
import { Money } from './money.js';

export class BankAccount extends AggregateRoot<BankAccountId> {
  private constructor(
    id: BankAccountId,
    public readonly owner: string,
    public readonly balance: Money,
    events: ReadonlyArray<TypedDomainEvent<Record<string, unknown>>> = []
  ) {
    super(id, events);
    this.validate();
  }

  protected validate(): void {
    if (!this.owner || this.owner.trim() === '') {
      throw new InvalidOwnerError();
    }
  }

  static reconstitute(id: BankAccountId, owner: string, balance: Money): BankAccount {
    return new BankAccount(id, owner, balance);
  }

  static open(id: BankAccountId, owner: string, initialBalance: Money): BankAccount {
    const event = AccountOpened.create(id.value, owner, initialBalance);
    return new BankAccount(id, owner, initialBalance, [event]);
  }

  deposit(amount: Money): BankAccount {
    const event = MoneyDeposited.create(this.id.value, amount);
    return new BankAccount(this.id, this.owner, this.balance.add(amount), [...this.getDomainEvents(), event]);
  }

  withdraw(amount: Money): BankAccount {
    if (amount.isGreaterThan(this.balance)) {
      throw new InsufficientFundsError();
    }
    const event = MoneyWithdrawn.create(this.id.value, amount);
    return new BankAccount(this.id, this.owner, this.balance.subtract(amount), [...this.getDomainEvents(), event]);
  }
}
