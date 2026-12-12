import { ValueObject } from '@aseguragonzalez/ts-seedwork';

import { InvalidBankAccountIdError } from './errors/invalid-bank-account-id.error.js';

export class BankAccountId extends ValueObject {
  public constructor(public readonly value: string) {
    super();
    this.validate();
  }

  protected validate(): void {
    if (!this.value || this.value.trim() === '') {
      throw new InvalidBankAccountIdError();
    }
  }
}
