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

    await unitOfWork.run(async () => {
      await unitOfWork.createSession();
      await repository.save(account);
      expect(await repository.findById(id)).toBeNull();
      await unitOfWork.commit();
    });

    expect(await repository.findById(id)).not.toBeNull();
  });

  it('drops the writes of a session on rollback', async () => {
    const unitOfWork = new InMemoryUnitOfWork();
    const repository = new InMemoryBankAccountRepository(unitOfWork);

    await unitOfWork.run(async () => {
      await unitOfWork.createSession();
      await repository.save(account);
      await unitOfWork.rollback();
    });

    expect(await repository.findById(id)).toBeNull();
  });

  it('keeps the sessions of concurrent scopes apart', async () => {
    const unitOfWork = new InMemoryUnitOfWork();
    const repository = new InMemoryBankAccountRepository(unitOfWork);
    const other = BankAccount.open(new BankAccountId('acc-2'), 'Bob', new Money(5, 'EUR'));
    let release!: () => void;
    const committed = new Promise<void>(resolve => (release = resolve));

    await Promise.all([
      unitOfWork.run(async () => {
        await unitOfWork.createSession();
        await repository.save(account);
        await committed;
        await unitOfWork.commit();
      }),
      unitOfWork.run(async () => {
        await unitOfWork.createSession();
        await repository.save(other);
        await unitOfWork.rollback();
        release();
      }),
    ]);

    expect(await repository.findById(id)).not.toBeNull();
    expect(await repository.findById(new BankAccountId('acc-2'))).toBeNull();
  });

  it('throws when a session is opened outside run()', async () => {
    await expect(new InMemoryUnitOfWork().createSession()).rejects.toThrow('outside of run()');
  });

  it('stores the aggregate without its domain events', async () => {
    const repository = new InMemoryBankAccountRepository();

    await repository.save(account);

    expect((await repository.findById(id))?.getDomainEvents()).toEqual([]);
  });
});
