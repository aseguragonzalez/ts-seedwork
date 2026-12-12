import {
  CommandBusBuilder,
  DeferredDomainEventBus,
  DomainEventPublishingRepository,
  QueryBusBuilder,
} from '@aseguragonzalez/ts-seedwork';
import { InMemoryIntegrationEventPublisher, InMemoryTaskScheduler } from '@aseguragonzalez/ts-seedwork/testing';

import { AccountOpenedDomainEventHandler } from './application/account-opened.domain-event-handler.js';
import { DepositMoneyCommand } from './application/deposit-money/deposit-money.command.js';
import { DepositMoneyHandler } from './application/deposit-money/deposit-money.handler.js';
import { GetBalanceHandler } from './application/get-balance/get-balance.handler.js';
import { GetBalanceQuery } from './application/get-balance/get-balance.query.js';
import { OpenAccountCommand } from './application/open-account/open-account.command.js';
import { OpenAccountHandler } from './application/open-account/open-account.handler.js';
import { SendWelcomeEmailTask } from './application/send-welcome-email/send-welcome-email.task.js';
import { SendWelcomeEmailTaskHandler } from './application/send-welcome-email/send-welcome-email.task-handler.js';
import { WithdrawMoneyCommand } from './application/withdraw-money/withdraw-money.command.js';
import { WithdrawMoneyHandler } from './application/withdraw-money/withdraw-money.handler.js';
import { AccountOpened } from './domain/events/account-opened.js';
import { AsyncLocalDomainEventBusContext } from './infrastructure/async-local-domain-event-bus-context.js';
import { InMemoryBankAccountRepository } from './infrastructure/in-memory-bank-account.repository.js';
import { InMemoryUnitOfWork } from './infrastructure/in-memory-unit-of-work.js';

// The composition root is the one module that imports every layer, so it lives outside them.
export function buildCommandBus() {
  const integrationEventPublisher = new InMemoryIntegrationEventPublisher();
  const taskScheduler = new InMemoryTaskScheduler();
  taskScheduler.register(SendWelcomeEmailTask.TYPE, new SendWelcomeEmailTaskHandler());

  // AsyncLocalDomainEventBusContext scopes the domain-event buffer per command dispatch, so a
  // single DeferredDomainEventBus instance stays safe under concurrent dispatches. The entry
  // point (here, the `.use(...)` step below) is responsible for opening that scope — the bus
  // itself only ever reads whatever buffer is "current".
  const domainEventContext = new AsyncLocalDomainEventBusContext();
  const domainEventBus = new DeferredDomainEventBus(domainEventContext);
  const unitOfWork = new InMemoryUnitOfWork();
  const bankAccountRepository = new InMemoryBankAccountRepository(unitOfWork);
  const publishingRepository = new DomainEventPublishingRepository(bankAccountRepository, domainEventBus);

  domainEventBus.subscribe(
    AccountOpened,
    new AccountOpenedDomainEventHandler(integrationEventPublisher, taskScheduler)
  );

  const commandBus = new CommandBusBuilder()
    .register(OpenAccountCommand, new OpenAccountHandler(publishingRepository))
    .register(DepositMoneyCommand, new DepositMoneyHandler(publishingRepository))
    .register(WithdrawMoneyCommand, new WithdrawMoneyHandler(publishingRepository))
    .use(inner => ({ dispatch: command => domainEventContext.run(() => inner.dispatch(command)) }))
    // Declared after the scope and before the coordination step, so domain event handlers (and the
    // outbox writes they make) run inside the transaction, before the commit.
    .withTransaction(unitOfWork)
    .withDomainEventCoordination(domainEventBus)
    .build();

  const queryBus = new QueryBusBuilder()
    .register(GetBalanceQuery, new GetBalanceHandler(bankAccountRepository))
    .build();

  return { commandBus, queryBus, integrationEventPublisher, taskScheduler, domainEventBus };
}
