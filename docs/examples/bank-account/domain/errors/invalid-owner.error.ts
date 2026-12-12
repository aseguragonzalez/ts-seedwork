import { DomainError } from '@aseguragonzalez/ts-seedwork';

export class InvalidOwnerError extends DomainError {
  constructor() {
    super('Owner cannot be empty', 'INVALID_OWNER');
  }
}
