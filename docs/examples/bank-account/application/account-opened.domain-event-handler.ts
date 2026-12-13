import { DomainEventHandler, IntegrationEventPublisher, TaskScheduler } from '@aseguragonzalez/ts-seedwork';

import { AccountOpened } from '../domain/events/account-opened.js';
import { AccountOpenedIntegrationEvent } from './account-opened.integration-event.js';
import { SendWelcomeEmailTask } from './send-welcome-email/send-welcome-email.task.js';

/**
 * AccountOpened is a real change of the BankAccount aggregate. Only a domain event handler translates it into an
 * integration event; it also schedules the welcome email, a task that reacts to this fact. A task that is part of a
 * use case is scheduled by its command handler instead. Both go to the outbox in the command's transaction, and the
 * email, a side effect outside the database, only happens after the commit.
 */
export class AccountOpenedDomainEventHandler implements DomainEventHandler<AccountOpened> {
  constructor(
    private readonly publisher: IntegrationEventPublisher,
    private readonly taskScheduler: TaskScheduler
  ) {}

  async handle(event: AccountOpened): Promise<void> {
    await this.publisher.publish([AccountOpenedIntegrationEvent.create(event)]);
    await this.taskScheduler.schedule(SendWelcomeEmailTask.create(event));
  }
}
