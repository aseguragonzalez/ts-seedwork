import { DomainError } from '@aseguragonzalez/ts-seedwork';

export class AccountNotFoundError extends DomainError {
  constructor(accountId: string) {
    super(`Account ${accountId} not found`, 'NOT_FOUND');
  }
}
