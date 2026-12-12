import { DomainError } from '@aseguragonzalez/ts-seedwork';

export class InsufficientFundsError extends DomainError {
  constructor() {
    super('Insufficient funds', 'INSUFFICIENT_FUNDS');
  }
}
