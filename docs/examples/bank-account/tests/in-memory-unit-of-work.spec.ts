import { BankAccount } from '../domain/bank-account.js';
import { BankAccountId } from '../domain/bank-account-id.js';
import { Money } from '../domain/money.js';
import { InMemoryBankAccountRepository } from '../infrastructure/in-memory-bank-account.repository.js';
import { InMemoryUnitOfWork } from '../infrastructure/in-memory-unit-of-work.js';

const id = new BankAccountId('acc-1');
const account = BankAccount.open(id, 'Alice', new Money(100, 'EUR'));

describe('InMemoryUnitOfWork', () => {
  it('applies the writes of a session on commit', async () => {
    const unitOfWork = new InMemoryUnitOfWork();
    const repository = new InMemoryBankAccountRepository(unitOfWork);

    await unitOfWork.createSession();
    await repository.save(account);
    expect(await repository.findById(id)).toBeNull();

    await unitOfWork.commit();
    expect(await repository.findById(id)).not.toBeNull();
  });

  it('drops the writes of a session on rollback', async () => {
    const unitOfWork = new InMemoryUnitOfWork();
    const repository = new InMemoryBankAccountRepository(unitOfWork);

    await unitOfWork.createSession();
    await repository.save(account);
    await unitOfWork.rollback();

    expect(await repository.findById(id)).toBeNull();
  });

  it('stores the aggregate without its domain events', async () => {
    const repository = new InMemoryBankAccountRepository();

    await repository.save(account);

    expect((await repository.findById(id))?.getDomainEvents()).toEqual([]);
  });
});
