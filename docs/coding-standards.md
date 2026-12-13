# Coding Standards — ts-seedwork

> When this document and `docs/examples/` disagree, the example is authoritative — it is compiled and tested by CI. Please open an issue so the discrepancy gets fixed.

## TypeScript Baseline

- `strict: true` enabled — no implicit `any`, no loose nulls
- `readonly` on all properties; prefer `Readonly<T>` for object shapes
- `abstract class` for base types (`BaseDomainEvent`, `BaseIntegrationEvent`, etc.)
- No `class` with public mutable state
- Async/await throughout; no raw Promise chains
- No per-layer `index.ts` barrels: import from the file that defines the symbol. A barrel loads every module it
  re-exports, so an entry point (a Cloud Function, a worker) pays the startup memory and time of code it never
  uses. A package's public entry points are the exception — this library's `src/index.ts` and
  `src/testing/index.ts` are what `@aseguragonzalez/ts-seedwork` and `/testing` export

## Do / Don't Overview

| Concern               | Do                                                                                                                                                                            | Don't                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Domain errors         | Throw `DomainError` subclasses                                                                                                                                                | Throw `Error` directly                                                                                              |
| Validation            | `protected validate()` in all four types; throw `DomainError` subclass in domain types, `ValidationErrors` in `Command`/`Query`; call `this.validate()` at end of constructor | Validate in handler                                                                                                 |
| Bus stack             | `Transactional → DomainEventCoordinator → Registry`                                                                                                                           | Skip layers                                                                                                         |
| Domain events         | Pass events array to `AggregateRoot` constructor; `DomainEventPublishingRepository` publishes via `DomainEventBusPublisher`                                                   | Call handlers directly                                                                                              |
| Integration events    | Publish via `IntegrationEventPublisher` from the `DomainEventHandler` that translates the domain event                                                                        | Publish from a command handler or the aggregate; promote domain events automatically                                |
| Tasks                 | Schedule via `TaskScheduler` from the command handler (part of the use case) or a `DomainEventHandler` (reacting to a domain fact)                                            | Invent a domain event to schedule a task; call task handlers directly; run side effects outside the database inline |
| Domain event handlers | Load and change another aggregate of the same bounded context                                                                                                                 | Change another bounded context's aggregate — publish an integration event                                           |
| Repository            | Inject `DomainEventPublishingRepository` decorator                                                                                                                            | Publish events in use case                                                                                          |
| Queries               | Return `Maybe<T>`                                                                                                                                                             | Return `null` / `undefined`                                                                                         |

---

## Domain Layer

### Entity

- Extend `Entity`; identity is typically a `ValueObject` subclass
- Don't override `equals()`: the base compares by `id` (through `id.equals()` when the id is a `ValueObject`)
- No setters; mutate state only through domain methods
- Implement `protected validate(): void`; throw a `DomainError` subclass for invalid state; call `this.validate()` at the end of the constructor

```typescript
class Account extends Entity<AccountId> {
  private constructor(
    id: AccountId,
    private readonly email: Email
  ) {
    super(id);
    this.validate();
  }

  protected validate(): void {}

  static create(id: AccountId, email: Email): Account {
    return new Account(id, email);
  }
}
```

### Value Object

- Extend `ValueObject`; all fields `readonly`
- Structural equality is automatic — `ValueObject.equals()` compares all own properties recursively; no override needed
- Implement `protected validate(): void`; throw a `DomainError` subclass there for invalid state; call `this.validate()` at end of constructor

```typescript
class Email extends ValueObject {
  constructor(public readonly value: string) {
    super();
    this.validate();
  }

  protected validate(): void {
    if (!this.value.includes('@')) {
      throw new InvalidEmailError(this.value);
    }
  }
}
```

### Aggregate Root

- Extend `AggregateRoot`; pass domain events to the constructor — the base class stores them for `getDomainEvents()`
- Behaviour methods return a new instance carrying the accumulated events (immutable pattern)
- A command changes one aggregate; domain event handlers may change other aggregates of the same bounded context in the same transaction
- Implement `protected validate(): void`; throw a `DomainError` subclass for invalid state; call `this.validate()` at the end of the constructor

```typescript
class BankAccount extends AggregateRoot<BankAccountId> {
  private constructor(
    id: BankAccountId,
    private readonly owner: string,
    private readonly balance: Money,
    events: ReadonlyArray<TypedDomainEvent<Record<string, unknown>>> = []
  ) {
    super(id, events);
    this.validate();
  }

  protected validate(): void {}

  static open(id: BankAccountId, owner: string, initialBalance: Money): BankAccount {
    const event = AccountOpened.create(id.value, owner, initialBalance);
    return new BankAccount(id, owner, initialBalance, [event]);
  }

  deposit(amount: Money): BankAccount {
    const event = MoneyDeposited.create(this.id.value, amount);
    return new BankAccount(this.id, this.owner, this.balance.add(amount), [...this.getDomainEvents(), event]);
  }
}
```

### Domain Events

- Extend `BaseDomainEvent<TPayload>`; payload fields are primitives only (no VOs, no entities)
- Pass `aggregateId` as the first constructor argument — identifies the emitting aggregate
- `type` and `version` belong on `IntegrationEvent`, not `DomainEvent`
- Named in past tense: `AccountOpened`, `OrderShipped`
- Raised only when an aggregate changes — never invented to trigger a task or an integration event

```typescript
type AccountOpenedPayload = {
  accountId: string;
  owner: string;
  amount: number;
  currency: string;
};

class AccountOpened extends BaseDomainEvent<AccountOpenedPayload> {
  static create(accountId: string, owner: string, initialBalance: Money): AccountOpened {
    return new AccountOpened(
      accountId, // aggregateId — first arg, required on every domain event
      { accountId, owner, amount: initialBalance.amount, currency: initialBalance.currency }
    );
  }

  private constructor(aggregateId: string, payload: AccountOpenedPayload) {
    super(aggregateId, payload);
  }
}
```

### Repository Interface

- Declared in Domain layer; no infrastructure imports
- Extend `Repository<TId, TAggregate>`; methods are identity-based only (`findById`, `save`, `deleteById`)
- Never add query methods (`findByEmail`, `findByStatus`) to the domain repository — define a read repository
  port in the application layer instead. For a trivial single-aggregate read, projecting inside the query
  handler from the domain repository is acceptable, as `get-balance.handler.ts` does; prefer a read port as soon
  as the read spans aggregates or needs its own projection.

```typescript
interface BankAccountRepository extends Repository<BankAccountId, BankAccount> {}
```

`Repository` only accepts an `AggregateRoot` subclass: an inner `Entity` is persisted through its aggregate's repository.

### Domain Errors

- One file per error; extend `DomainError`
- Name describes the violated invariant, not the HTTP status

```typescript
class AccountAlreadyExistsError extends DomainError {
  constructor(email: string) {
    super(`Account with email ${email} already exists`, 'ACCOUNT_ALREADY_EXISTS');
  }
}
```

- `DomainError`'s constructor requires a `code: string` as the second argument — it is not optional. This code
  is part of the public contract and can reach API consumers, so pick a stable, descriptive value.

---

## Application Layer

### Command / Query

- `Command` and `Query` are abstract classes; concrete subclasses extend them (`extends Command`, not `implements Command`)
- Implement `protected validate(): void`; throw `ValidationErrors` inside it
- Call `this.validate()` at the end of the constructor — validation fires at construction time

```typescript
class OpenAccountCommand extends Command {
  constructor(
    readonly accountId: string,
    readonly owner: string,
    readonly amount: number,
    readonly currency: string
  ) {
    super();
    this.validate();
  }

  protected validate(): void {
    const errors: ValidationErrorDetail[] = [];
    if (!this.accountId) {
      errors.push({ code: 'INVALID_ACCOUNT_ID', message: 'Account ID is required' });
    }
    if (!this.owner) {
      errors.push({ code: 'INVALID_OWNER', message: 'Owner is required' });
    }
    if (errors.length) {
      throw new ValidationErrors(errors);
    }
  }
}
```

### CommandHandler / QueryHandler

- Implement `CommandHandler<TCommand>` or `QueryHandler<TQuery, TResult>`
- Entry point method is `handle()` (not `execute()`)
- `CommandHandler.handle()` returns `Promise<void>` — the bus wraps the outcome in `Result`
- `QueryHandler.handle()` returns `Promise<Maybe<TResult>>`, not `Promise<void>` — the result type is not
  carried by `Query`
- One handler per command/query; no business logic outside the handler
- `Query` is **not** generic. The result type is declared on the handler — `QueryHandler<GetBalanceQuery, BalanceData>` —
  not on the query. `class GetBalanceQuery extends Query<BalanceData>` does not compile.

```typescript
class OpenAccountHandler implements CommandHandler<OpenAccountCommand> {
  constructor(private readonly accounts: BankAccountRepository) {}

  async handle(command: OpenAccountCommand): Promise<void> {
    const account = BankAccount.open(
      new BankAccountId(command.accountId),
      command.owner,
      new Money(command.amount, command.currency)
    );
    await this.accounts.save(account);
  }
}
```

### Execution context — correlationId propagation

`correlationId` is a cross-cutting tracing concern set at the entry point and read by any component that needs it — without threading it through function signatures. The `Command` does **not** carry `correlationId`.

```typescript
// shared module, e.g. context.ts
import { AsyncLocalStorage } from 'node:async_hooks';

export const correlationStore = new AsyncLocalStorage<string>();

// Entry point (API controller, subscriber)
const correlationId = req.headers['x-correlation-id'] ?? randomUUID();
correlationStore.run(correlationId, () => next());
```

`AsyncLocalStorage` propagates the value automatically through all async calls within the same execution context.

> `DomainEventBusContext` (see "DomainEventBus Wiring" below) follows this same idiom applied to the deferred domain-event buffer instead of a correlation id — the entry point owns the scoping, and `DeferredDomainEventBus` just reads whatever buffer is "current".

---

### Integration Events

Application layer contracts — no infrastructure imports.

- `BaseIntegrationEvent` carries `type`, `version`, `aggregateId`, `payload`, `correlationId` (required), `causationId?`, `metadata?`
- Declare `static readonly TYPE` and `static readonly VERSION` on every concrete subclass
- Use a static factory method `create(event)` to construct from a domain event
- Publish only from the `DomainEventHandler` that translates the domain event; never from a command handler or the aggregate
- No domain event becomes an integration event automatically: a handler translates it explicitly
- `IntegrationEventPublisher.publish()` takes `ReadonlyArray<IntegrationEvent>`

```typescript
type AccountOpenedPayload = {
  accountId: string;
  owner: string;
  amount: number;
  currency: string;
};

class AccountOpenedIntegrationEvent extends BaseIntegrationEvent<AccountOpenedPayload> {
  static readonly TYPE = 'banking.bank_account.account_opened';
  static readonly VERSION = '1';

  static create(event: AccountOpened): AccountOpenedIntegrationEvent {
    return new AccountOpenedIntegrationEvent(
      event.aggregateId,
      {
        accountId: event.payload.accountId,
        owner: event.payload.owner,
        amount: event.payload.amount,
        currency: event.payload.currency,
      },
      correlationStore.getStore() ?? randomUUID(), // from execution context
      event.id // causationId
    );
  }

  private constructor(aggregateId: string, payload: AccountOpenedPayload, correlationId: string, causationId?: string) {
    super(
      AccountOpenedIntegrationEvent.TYPE,
      AccountOpenedIntegrationEvent.VERSION,
      aggregateId,
      payload,
      correlationId,
      causationId
    );
  }
}

class AccountOpenedDomainEventHandler implements DomainEventHandler<AccountOpened> {
  constructor(private readonly publisher: IntegrationEventPublisher) {}

  async handle(event: AccountOpened): Promise<void> {
    await this.publisher.publish([AccountOpenedIntegrationEvent.create(event)]);
  }
}
```

**Key rules:**

- `correlationId` comes from the execution context (`AsyncLocalStorage`) — set at the entry point
- `causationId` is the domain event `id` — records what directly triggered this integration event
- `publish()` takes an array — pass `[event]` even for a single event
- `IntegrationEventPublisher` is a port; wired to `OutboxIntegrationEventPublisher` in infrastructure

### Background Tasks

Application layer contracts — no infrastructure imports.

- `BaseBackgroundTask` provides the constructor; subclasses declare `static readonly TYPE`
- `TaskHandler<T>` implements `handle(task: T): Promise<void>` — design for idempotency
- `TaskScheduler` port: `schedule(task): Promise<void>` — schedule from the command handler when the task is part of the use case, or from a `DomainEventHandler` when it reacts to a domain fact

```typescript
class SendWelcomeEmailTask extends BaseBackgroundTask {
  static readonly TYPE = 'banking.send-welcome-email';

  static create(event: AccountOpened): SendWelcomeEmailTask {
    return new SendWelcomeEmailTask(
      { accountId: event.aggregateId },
      correlationStore.getStore() ?? randomUUID(),
      event.id
    );
  }

  private constructor(payload: Record<string, unknown>, correlationId: string, causationId?: string) {
    super(SendWelcomeEmailTask.TYPE, payload, correlationId, causationId);
  }
}

class SendWelcomeEmailTaskHandler implements TaskHandler<SendWelcomeEmailTask> {
  async handle(task: SendWelcomeEmailTask): Promise<void> {
    // idempotent — safe to retry
  }
}

class AccountOpenedDomainEventHandler implements DomainEventHandler<AccountOpened> {
  constructor(
    private readonly publisher: IntegrationEventPublisher,
    private readonly scheduler: TaskScheduler
  ) {}

  async handle(event: AccountOpened): Promise<void> {
    await this.publisher.publish([AccountOpenedIntegrationEvent.create(event)]);
    await this.scheduler.schedule(SendWelcomeEmailTask.create(event));
  }
}
```

**Key rules:**

- `TYPE` static string is the discriminator — used by the task runner to route to the handler. Namespace it by
  bounded context: `<context>.<imperative-kebab-case>` (`banking.send-welcome-email`)
- Handlers must be idempotent; the outbox may deliver a task more than once
- `causationId` is the triggering domain event's `id` when a domain event handler schedules the task; a task the command handler schedules leaves it unset
- A task is a technical mechanism, not a business fact: the command handler schedules it when it is part of the use case (e.g. send a password reset email, refresh a counter, fan a purge out into per-item tasks), a domain event handler when it reacts to a domain fact. Never invent a domain event to schedule one
- Side effects outside the database (email, HTTP calls) run in a `TaskHandler`, never inline in a command or domain event handler, so they happen only after the commit

---

## Infrastructure Layer

### Repository Implementation

- Implement the domain interface; extend a base ORM/driver adapter
- Wrap with `DomainEventPublishingRepository` decorator — the decorator reads `aggregate.getDomainEvents()` and publishes via `DomainEventBusPublisher`
- The use-case handler is unaware of event publishing

```typescript
// wired in composition root:
const repo = new DomainEventPublishingRepository(
  new PostgresAccountRepository(db),
  domainEventBus // typed as DomainEventBusPublisher
);
```

### DomainEventBus Wiring

Three interfaces serve different roles:

| Interface                  | Used by                                           |
| -------------------------- | ------------------------------------------------- |
| `DomainEventBusPublisher`  | `DomainEventPublishingRepository` decorator       |
| `DomainEventBusSubscriber` | Composition root — registers handlers             |
| `DomainEventBus`           | `CommandBusBuilder.withDomainEventCoordination()` |

`DeferredDomainEventBus` implements all three. Buffer is keyed by `event.id` — idempotent if the same aggregate is saved more than once in the same transaction. It does not own a buffer field itself — its constructor takes a `DomainEventBusContext` (`{ current(): Map<string, DomainEvent> }`) and every method resolves the live buffer through it, so the entry point (not this library) decides how the buffer is scoped per unit of work (see "Execution context — correlationId propagation" above for the same idiom applied to tracing). The `context` parameter **defaults** to an internal single-buffer implementation, so `new DeferredDomainEventBus()` with no argument keeps working exactly as before this parameter was added — pass an explicit `DomainEventBusContext` (e.g. `AsyncLocalStorage`-backed) to opt into per-scope isolation under concurrency.

```typescript
// composition root — domainEventBusContext is provided by the entry point
// (e.g. an AsyncLocalStorage-backed implementation scoping one buffer per request/invocation)
const domainEventBus = new DeferredDomainEventBus(domainEventBusContext);

// register handlers (DomainEventBusSubscriber)
domainEventBus.subscribe(AccountOpened, new AccountOpenedDomainEventHandler(integrationPublisher, taskScheduler));

// wrap domain repository (DomainEventBusPublisher)
const accounts = new DomainEventPublishingRepository(new PostgresAccountRepository(db), domainEventBus);

// dispatch() drains the buffer and calls handlers, including events they publish; discard() clears without processing
// both are called internally by DomainEventCoordinatorCommandBus
```

**Key methods on `DeferredDomainEventBus`:**

- `publish(events)` — buffers events keyed by `event.id` (idempotent)
- `subscribe(EventClass, handler)` — registers a handler for a specific event type
- `dispatch()` — drains the buffer and invokes matching handlers, in rounds: events that handlers publish while it runs (e.g. a handler saving another aggregate through a `DomainEventPublishingRepository`) are dispatched in the next round, before `dispatch()` returns. After 10 rounds that still publish events it throws, so a cycle between handlers fails the command instead of looping. If a handler throws, the buffer is cleared before the error propagates.
- `discard()` — clears the buffer without invoking handlers

### CommandBus Stack

Three decorators compose the stack. Declaration order in `CommandBusBuilder` determines wrapping: **first declared = outermost** (runs first on every `dispatch` call).

Dispatch execution order:

```
Transactional → DomainEventCoordinator → Registry
```

`CommandBusBuilder` composes them — declare outermost first:

```typescript
const commandBus = new CommandBusBuilder()
  .register(OpenAccountCommand, new OpenAccountHandler(accounts))
  .withTransaction(unitOfWork) // outermost — opens transaction first
  .withDomainEventCoordination(domainEventBus) // dispatches events after handler, inside transaction
  .build();
```

**Flow per command:**

1. `TransactionalCommandBus` opens a UoW transaction; commits only on `Result.ok()`. A `Result.failed()` (a `DomainError` thrown by the handler) or any exception rolls it back, so a rejected command never leaves partial writes
2. `DomainEventCoordinatorCommandBus` calls `dispatch()` after the handler returns, `discard()` on rollback
3. `RegistryCommandBus` routes to the correct `CommandHandler.handle()`

Validation happens before the bus is involved — `new OpenAccountCommand(...)` throws `ValidationErrors` at construction time if the input is invalid.

With a scoped `DomainEventBusContext` (e.g. `AsyncLocalStorage`-backed), the step that opens the scope is declared first, before `.withTransaction()`, so the coordinator reads the scoped buffer — see `docs/examples/bank-account/composition-root.ts`.

### Outbox Implementations (Infrastructure)

- `OutboxIntegrationEventPublisher implements IntegrationEventPublisher` — persists to `IntegrationEventOutboxRecord`
- `OutboxTaskScheduler implements TaskScheduler` — persists to `TaskOutboxRecord`
- Both outboxes have independent schemas and lifecycles
- The `IntegrationEventOutboxRepository` and `TaskOutboxRepository` implementations write through the same `UnitOfWork` session as the aggregate repositories; otherwise the outbox record is not atomic with the state change

### InMemory Implementations (Testing)

All InMemory types expose a spy interface for test assertions and a `reset()` method:

- `InMemoryIntegrationEventPublisher` implements `IntegrationEventPublisherSpy` — inspect via `published`
- `InMemoryTaskScheduler` implements `TaskSchedulerSpy` — inspect via `scheduled`
- `InMemoryIntegrationEventOutboxRepository` implements `IntegrationEventOutboxRepositorySpy`
- `InMemoryTaskOutboxRepository` implements `TaskOutboxRepositorySpy`
- `InMemoryRepository` — use `RepositorySpy<TId, TAggregate>` interface with `all` and `reset()`. It stores the aggregate as saved, events included, so behind a `DomainEventPublishingRepository` the next load re-publishes them; override `save` to store the reconstituted form, as `InMemoryBankAccountRepository` in the example does
- `DeferredDomainEventBusSpy` — extends `DeferredDomainEventBus` with `pending` getter and `reset()`

```typescript
// spy usage in tests
const publisher = new InMemoryIntegrationEventPublisher();
// ... run use case ...
expect(publisher.published).toHaveLength(1);
expect(publisher.published[0]).toBeInstanceOf(AccountOpenedIntegrationEvent);
publisher.reset();
```

`InMemoryTaskScheduler` additionally supports `register(type, handler)` and `executeScheduled()` to simulate the full outbox → task runner cycle in functional tests:

```typescript
const scheduler = new InMemoryTaskScheduler();
scheduler.register(SendWelcomeEmailTask.TYPE, new SendWelcomeEmailTaskHandler());
// ... run use case ...
await scheduler.executeScheduled(); // executes all scheduled tasks in-process
```

---

## Result

```typescript
// Command bus returns Result — inspect at the entry point
const result = await commandBus.dispatch(command);

if (result.isFailed()) {
  return errorResponse(result.errors);
}
```

`Result.ok()` — success. `Result.failed(errors)` — domain failure.

---

## Naming Conventions

| Artifact             | Convention                                    | Example                         |
| -------------------- | --------------------------------------------- | ------------------------------- |
| Entity               | `PascalCase`                                  | `Account`                       |
| Value Object         | `PascalCase`                                  | `Email`, `AccountId`            |
| Aggregate            | `PascalCase`                                  | `Order`                         |
| Domain Event         | past tense `PascalCase`                       | `AccountOpened`                 |
| Integration Event    | past tense + `IntegrationEvent` suffix        | `AccountOpenedIntegrationEvent` |
| Background Task      | imperative + `Task`                           | `SendWelcomeEmailTask`          |
| Command              | imperative + `Command`                        | `OpenAccountCommand`            |
| Query                | verb phrase + `Query`                         | `GetBalanceQuery`               |
| Command handler      | imperative + `Handler`                        | `OpenAccountHandler`            |
| Query handler        | noun phrase + `Handler`                       | `GetBalanceHandler`             |
| Repository interface | noun + `Repository`                           | `AccountRepository`             |
| Repository impl      | driver + noun + `Repository`                  | `PostgresAccountRepository`     |
| Domain error         | descriptive + `Error` (extends `DomainError`) | `AccountAlreadyExistsError`     |
| File                 | `kebab-case` + dotted role suffix             | `open-account.handler.ts`       |

Role suffixes in use: `.command.ts`, `.handler.ts`, `.query.ts`, `.response.ts`, `.repository.ts`,
`.integration-event.ts`, `.domain-event-handler.ts`, `.task.ts`, `.task-handler.ts`, `.error.ts` (one per
file under `domain/errors/`). Domain events and value
objects carry no suffix. Every internal import needs a `.js` extension, even when the target is a `.ts` file.
