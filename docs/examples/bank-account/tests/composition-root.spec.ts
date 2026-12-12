import { AccountOpenedIntegrationEvent } from '../application/account-opened.integration-event.js';
import { correlationContext } from '../application/correlation-context.js';
import { DepositMoneyCommand } from '../application/deposit-money/deposit-money.command.js';
import { GetBalanceQuery } from '../application/get-balance/get-balance.query.js';
import type { BalanceData } from '../application/get-balance/get-balance.response.js';
import { OpenAccountCommand } from '../application/open-account/open-account.command.js';
import { buildCommandBus } from '../composition-root.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('Composition root — OpenAccountCommand end-to-end', () => {
  it('dispatches the domain event and publishes the integration event', async () => {
    const { commandBus, integrationEventPublisher } = buildCommandBus();

    const result = await commandBus.dispatch(new OpenAccountCommand('acc-1', 'Alice', 100, 'EUR'));

    expect(result.isOk()).toBe(true);
    expect(integrationEventPublisher.published).toHaveLength(1);

    const event = integrationEventPublisher.published[0];
    expect(event).toBeInstanceOf(AccountOpenedIntegrationEvent);
    expect(event.type).toBe('banking.bank_account.account_opened');
    expect(event.version).toBe('1');
    expect(event.aggregateId).toBe('acc-1');
    expect(event.payload).toEqual({ accountId: 'acc-1', owner: 'Alice', amount: 100, currency: 'EUR' });
    expect(event.causationId).toMatch(UUID_RE);
    expect(event.correlationId).toMatch(UUID_RE);
  });

  it('carries the correlation ID the entry point set', async () => {
    const { commandBus, integrationEventPublisher, taskScheduler } = buildCommandBus();
    const correlationId = crypto.randomUUID();

    await correlationContext.run(correlationId, () =>
      commandBus.dispatch(new OpenAccountCommand('acc-1', 'Alice', 100, 'EUR'))
    );

    expect(integrationEventPublisher.published[0].correlationId).toBe(correlationId);
    expect(taskScheduler.scheduled[0].correlationId).toBe(correlationId);
  });

  it('commits the writes of a successful command', async () => {
    const { commandBus, queryBus } = buildCommandBus();

    await commandBus.dispatch(new OpenAccountCommand('acc-1', 'Alice', 100, 'EUR'));
    await commandBus.dispatch(new DepositMoneyCommand('acc-1', 50, 'EUR'));

    const balance = await queryBus.ask<BalanceData>(new GetBalanceQuery('acc-1'));
    expect(balance.value?.amount).toBe(150);
  });

  it('keeps the writes of a command when a concurrent one fails', async () => {
    const { commandBus, queryBus } = buildCommandBus();

    const [ok, failed] = await Promise.all([
      commandBus.dispatch(new OpenAccountCommand('acc-1', 'Alice', 10, 'EUR')),
      commandBus.dispatch(new DepositMoneyCommand('unknown', 5, 'EUR')),
    ]);

    expect(ok.isOk()).toBe(true);
    expect(failed.isFailed()).toBe(true);
    const balance = await queryBus.ask<BalanceData>(new GetBalanceQuery('acc-1'));
    expect(balance.isJust()).toBe(true);
  });

  it('does not publish integration events when the command returns a domain failure', async () => {
    const { commandBus, integrationEventPublisher } = buildCommandBus();

    // Deposit on a non-existent account — handler throws AccountNotFoundError → Result.failed
    const result = await commandBus.dispatch(new DepositMoneyCommand('unknown', 50, 'EUR'));

    expect(result.isFailed()).toBe(true);
    expect(integrationEventPublisher.published).toHaveLength(0);
  });
});
