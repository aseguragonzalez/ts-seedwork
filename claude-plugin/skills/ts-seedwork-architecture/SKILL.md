---
name: ts-seedwork-architecture
description: Use when writing or changing code in a TypeScript project that depends on @aseguragonzalez/ts-seedwork, or when starting a new product on that stack (DDD, CQRS, hexagonal) - adding a command, query, domain event, integration event, background task, outbox, repository or unit of work, wiring the composition root, or writing their tests. Tells you which of the package's shipped guides and example files to read for the task.
---

# ts-seedwork architecture

The package ships its guides and a complete, tested example next to its code. Read them from there rather than
from memory: they match the installed version.

```
node_modules/@aseguragonzalez/ts-seedwork/docs/
  best-practices.md        design rules: layers, aggregates, CQRS, domain vs integration events vs tasks
  coding-standards.md      how each building block is written, naming, file suffixes
  component-reference.md   every export with its signature, plus the /testing doubles
  architecture.md          service anatomy: API, subscriber, publisher, worker, outbox, idempotency, tracing
  getting-started.md       the smallest end-to-end walkthrough
  examples/bank-account/   domain/, application/, infrastructure/, composition-root.ts, tests/
```

If `docs/` is missing there, the installed version predates shipped docs: read them at
https://github.com/aseguragonzalez/ts-seedwork/tree/main/docs, or suggest upgrading the package.

When the repository has no code of its own yet, take `examples/bank-account/` as the structural reference: its folder
layout, file suffixes, one folder per use case under `application/`, and a composition root outside the layers. When
the repository already has code, follow its existing conventions first and use the docs for what it doesn't show.

## What to read for each task

Paths below are relative to `docs/`; `example/` means `examples/bank-account/`.

| Task                                      | Example files                                                                                                                                                  | Guide sections                                                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| New command                               | `example/application/open-account/`, `example/tests/open-account.handler.spec.ts`                                                                              | coding-standards "Command / Query", "CommandHandler / QueryHandler"; best-practices 3.1, 3.5, 3.7            |
| New query                                 | `example/application/get-balance/`, `example/tests/get-balance.handler.spec.ts`                                                                                | best-practices 3.2, 3.6; coding-standards "Repository Interface" (read ports)                                |
| New aggregate, entity or value object     | `example/domain/bank-account.ts`, `money.ts`, `bank-account-id.ts`, `errors/`                                                                                  | best-practices 2.1-2.3; coding-standards "Domain Layer"                                                      |
| New domain event and its handler          | `example/domain/events/`, `example/application/account-opened.domain-event-handler.ts`                                                                         | best-practices 2.4, 4.1, 4.4; coding-standards "Domain Events", "DomainEventBus Wiring"                      |
| Integration event                         | `example/application/account-opened.integration-event.ts`, `correlation-context.ts`                                                                            | best-practices 4.2; coding-standards "Integration Events"; architecture 4 (correlation and causation)        |
| Background task                           | `example/application/send-welcome-email/`, `example/tests/send-welcome-email.task-handler.spec.ts`                                                             | best-practices 4.3; coding-standards "Background Tasks"; architecture 2.7                                    |
| Outbox (publisher, worker)                | none; the example uses in-memory doubles                                                                                                                       | component-reference "OutboxIntegrationEventPublisher / OutboxTaskScheduler"; architecture 2.5, 2.7, 3.1, 3.3 |
| Repository or unit of work                | `example/domain/bank-account.repository.ts`, `example/infrastructure/in-memory-bank-account.repository.ts`, `example/infrastructure/in-memory-unit-of-work.ts` | component-reference "Repository", "UnitOfWork", "TransactionalCommandBus", "DomainEventPublishingRepository" |
| Composition root, bus wiring              | `example/composition-root.ts`                                                                                                                                  | coding-standards "CommandBus Stack"; component-reference "CommandBusBuilder"                                 |
| Tests                                     | `example/tests/`                                                                                                                                               | component-reference "Testing"                                                                                |
| Choosing event, integration event or task | -                                                                                                                                                              | best-practices 4.4 (decision guide)                                                                          |

Integration events and background tasks are written to the outbox inside the command's transaction. A domain event
exists only because an aggregate changed; never invent one. Only a `DomainEventHandler` publishes an integration
event, translating the domain event it reacts to (its `id` becomes the `causationId`), as
`example/application/account-opened.domain-event-handler.ts` shows; a command handler never does. A background task is
a technical mechanism: the command handler schedules it when it is part of the use case, a domain event handler when
it reacts to a domain fact. Side effects outside the database always go through a task. A domain event handler may
load and change another aggregate of the same bounded context in the same transaction; to reach another bounded
context it publishes an integration event.

## Where order matters

Wiring a command bus with `CommandBusBuilder`: the first declared step is the outermost. Declare, in this order:

1. `.use(...)` that opens the per-request async scope, when you have one: the `DomainEventBusContext` buffer and,
   when the unit of work keeps its session in the async context, that session. Concurrent commands then never share
   either.
2. `.withTransaction(unitOfWork)`, so everything below it runs before the commit.
3. `.withDomainEventCoordination(domainEventBus)`, so domain event handlers, and the outbox writes they make, run
   inside that transaction.

Adding a domain event handler: subscribe it on the `DeferredDomainEventBus` in the composition root. The
`DomainEventPublishingRepository` has to publish into the same buffer, so it uses that bus, or another publisher over
the same `DomainEventBusContext`.

## Gotchas

- Without `.withDomainEventCoordination()` nothing dispatches the buffer: handlers never run, and with the default
  context the events stay buffered into the next command.
- `new DeferredDomainEventBus()` with no argument shares one buffer across concurrent requests. A server passes an
  `AsyncLocalStorage`-backed context, as `example/infrastructure/async-local-domain-event-bus-context.ts` does.
- A repository's `save` has to store the aggregate without its events (`reconstitute`), or the next command loads
  the old events and publishes them again. `InMemoryRepository` from `/testing` stores them as saved, which is why
  the example writes its own in-memory repository.
- The base classes don't call `validate()`: the subclass calls it at the end of its constructor, once its fields are
  assigned.
- Only a `DomainError` becomes `Result.failed`. `ValidationErrors` is thrown by the command or query constructor,
  before the bus, so the entry point handles it. The query bus maps nothing, so a `DomainError` in a query handler
  surfaces as an exception; validate query input in the query constructor.
- The domain event bus routes by the event's exact class: a handler subscribed to a base class doesn't receive
  subclasses.
- The package is ESM-only (its `exports` map has no `require` condition), so it can't be `require()`d. A project
  compiled by `tsc` for Node uses `"type": "module"` with `NodeNext`, where relative imports end in `.js`; bundler
  resolution works too.
- The outbox repositories have to write through the unit of work's session; otherwise the outbox record isn't atomic
  with the aggregate.
