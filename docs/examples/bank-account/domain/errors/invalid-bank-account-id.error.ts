import { DomainError } from '@aseguragonzalez/ts-seedwork';

export class InvalidBankAccountIdError extends DomainError {
  constructor() {
    super('BankAccountId cannot be empty', 'INVALID_BANK_ACCOUNT_ID');
  }
}
