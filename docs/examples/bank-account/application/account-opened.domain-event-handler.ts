import { DomainEventHandler, IntegrationEventPublisher, TaskScheduler } from '@aseguragonzalez/ts-seedwork';

import { AccountOpened } from '../domain/events/account-opened.js';
import { AccountOpenedIntegrationEvent } from './account-opened.integration-event.js';
import { SendWelcomeEmailTask } from './send-welcome-email/send-welcome-email.task.js';

/**
 * OpenAccountCommand changes an aggregate, so the handler of its domain event writes what leaves the bounded context
 * to the outbox, in the command's transaction. A command that changes no aggregate publishes or schedules from its
 * command handler instead. The welcome email is a side effect outside the database, so it goes through a task.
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
