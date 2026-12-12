import { ValueObject } from '@aseguragonzalez/ts-seedwork';

import { CurrencyMismatchError } from './errors/currency-mismatch.error.js';
import { InvalidAmountError } from './errors/invalid-amount.error.js';
import { InvalidCurrencyError } from './errors/invalid-currency.error.js';

export class Money extends ValueObject {
  constructor(
    public readonly amount: number,
    public readonly currency: string
  ) {
    super();
    this.validate();
  }

  protected validate(): void {
    if (this.amount < 0) {
      throw new InvalidAmountError(this.amount);
    }
    if (!this.currency || this.currency.trim() === '') {
      throw new InvalidCurrencyError();
    }
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount + other.amount, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount - other.amount, this.currency);
  }

  isGreaterThan(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.amount > other.amount;
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new CurrencyMismatchError(this.currency, other.currency);
    }
  }
}
