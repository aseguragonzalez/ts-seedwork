# Component Reference

Everything below is exported from the package root (`@aseguragonzalez/ts-seedwork`), except the in-memory test doubles in [Testing](#testing), which come from `@aseguragonzalez/ts-seedwork/testing`.

---

## Shared

### `Logger`

- **Role:** Cross-cutting logging port.
- **Methods:** `debug`, `info`, `warn` take `(message: string, extra?: Record<string, unknown>)`; `error` and `fatal` take `(message: string, error: Error, extra?: Record<string, unknown>)`.
- **Usage:** Inject into handlers or infrastructure implementations; implement with your logging library.

---

## Domain layer

### `Entity<ID>`

- **Role:** Base class for DDD entities. Identity over attributes — two entities are equal when they share the same `id`, regardless of other properties.
- **Usage:** Extend with your entity class. The `id` property is `public readonly`. Pass the id to `super(id)`. Throws if `id` is `null` or `undefined`.
- **Key methods:** `equals(other: Entity<ID>): boolean` — delegates to `id.equals(otherId)` when `id` has an `equals` method (e.g. a `ValueObject` ID), falls back to `===` otherwise.

```typescript
class Transaction extends Entity<TransactionId> {
  constructor(
    id: TransactionId,
    public readonly amount: Money
  ) {
    super(id);
  }
}
```

---

### `AggregateRoot<ID>`

- **Role:** Root of an aggregate. Single entry point for state changes. Records domain events without side effects.
- **Usage:** Extend with your aggregate class. Pass the `id` (and optionally an initial `events` array for reconstitution) to `super`. Behavior methods return a **new instance** — never mutate `this`. Call `getDomainEvents()` in the handler to retrieve accumulated events before saving.
- **Key methods:**
  - `getDomainEvents(): ReadonlyArray<TypedDomainEvent<Record<string, unknown>>>` — pure read; returns a copy of the current event list. Calling it twice returns the same events. Has no side effects.

```typescript
class BankAccount extends AggregateRoot<BankAccountId> {
  private constructor(
    id: BankAccountId,
    public readonly owner: string,
    public readonly balance: Money,
    events: ReadonlyArray<TypedDomainEvent<Record<string, unknown>>> = []
  ) {
    super(id, events);
    this.validate();
  }

  protected validate(): void {}

  static open(id: BankAccountId, owner: string, balance: Money): BankAccount {
    const event = AccountOpened.create(id.value, owner, balance);
    return new BankAccount(id, owner, balance, [event]);
  }

  deposit(amount: Money): BankAccount {
    const event = MoneyDeposited.create(this.id.value, amount);
    return new BankAccount(this.id, this.owner, this.balance.add(amount), [...this.getDomainEvents(), event]);
  }
}
```

The handler pattern after this design:

```typescript
const account = await repository.findById(id); // null when absent: throw a DomainError such as AccountNotFoundError
const updated = account.deposit(amount); // returns new instance with accumulated event
await repository.save(updated); // DomainEventPublishingRepository publishes events
```

**Important — `reconstitute` pattern:** When loading an aggregate from persistence, always reconstitute it without domain events (events have already been published). Define a `static reconstitute(...)` factory that passes an empty events list. The repository's `save` implementation should store the reconstituted form (or persist only the state, and rebuild with `reconstitute` in `findById`). Otherwise the next command loads an aggregate that still carries old events, its `save` publishes them again, and their handlers run a second time. This ensures each command execution starts with a clean event slate and `getDomainEvents()` only returns events raised during the current operation.

```typescript
static reconstitute(id: BankAccountId, owner: string, balance: Money): BankAccount {
  return new BankAccount(id, owner, balance); // no events — already published
}
```

---

### `ValueObject`

- **Role:** Immutable object defined entirely by its attributes. Two value objects are equal when all their properties are equal.
- **Usage:** Extend and keep all properties `readonly`. Call `super()` from your constructor, then call `this.validate()` after all properties are assigned. Implement `protected validate(): void` — throw a `DomainError` subclass on invalid state.
- **Supported property types in `equals`:** primitives (`===`), nested `ValueObject` (recursive), `Date` (by timestamp), arrays of the previous types.
- **Key methods:** `equals(other: ValueObject): boolean`, `toString(): string` (auto-generated from property names and values).

```typescript
class Money extends ValueObject {
  constructor(
    public readonly amount: number,
    public readonly currency: string
  ) {
    super();
    this.validate();
  }

  protected validate(): void {
    if (this.amount < 0) {
      throw new InvalidAmountError();
    }
  }
}
```

---

### `DomainEvent` / `TypedDomainEvent` / `BaseDomainEvent`

- **`DomainEvent`** — base interface: `{ readonly id: string; readonly aggregateId: string; readonly occurredAt: Date }`. Used as the base constraint for event handlers.
- **`TypedDomainEvent<TPayload>`** — extends `DomainEvent` adding `readonly payload: TPayload`. Used by concrete handlers for compile-time typed access to event data.
- **`BaseDomainEvent<TPayload>`** — abstract class implementing `TypedDomainEvent<TPayload>`. Constructor: `(aggregateId: string, payload: TPayload, id?: string, occurredAt?: Date)` — `id` defaults to `crypto.randomUUID()`, `occurredAt` defaults to `new Date()`.
- **Usage:** Extend `BaseDomainEvent<TPayload>` per event type with a typed payload alias. Use a `private constructor` and a `static create(...)` factory. Name events in past tense. Keep payload serializable (primitives only).

```typescript
type MoneyDepositedPayload = { accountId: string; amount: number; currency: string };

class MoneyDeposited extends BaseDomainEvent<MoneyDepositedPayload> {
  static create(accountId: string, amount: Money): MoneyDeposited {
    return new MoneyDeposited(accountId, { accountId, amount: amount.amount, currency: amount.currency });
  }
  private constructor(aggregateId: string, payload: MoneyDepositedPayload) {
    super(aggregateId, payload);
  }
}
```

---

### `Repository<ID, T>`

- **Role:** Collection-like port for an aggregate. Defined in the domain layer; implemented in infrastructure.
- **Methods:** `findById(id: ID): Promise<T | null>`, `save(entity: T): Promise<void>`, `deleteById(id: ID): Promise<void>`.
- **Usage:** Define a typed sub-interface per aggregate in the domain layer. Implement in infrastructure.
- **Events are published by the decorator, not the repository:** wrap the implementation in [`DomainEventPublishingRepository`](#domaineventpublishingrepositoryid-t).

```typescript
// domain/bank-account.repository.ts
export interface BankAccountRepository extends Repository<BankAccountId, BankAccount> {}
```

---

### `UnitOfWork`

- **Role:** Transaction boundary port. Defined in domain; implemented in infrastructure.
- **Methods:** `createSession(): Promise<void>`, `commit(): Promise<void>`, `rollback(): Promise<void>`.
- **Usage:** Implement for your persistence mechanism (DB transaction, etc.); the implementation depends on each project's database and driver. Used by `TransactionalCommandBus`. The example's `InMemoryUnitOfWork` is a stand-in that stages writes until `commit()`. The repositories and the outbox repositories must write through the session `createSession()` opened, or their writes fall outside the transaction.

---

### `DomainError`

- **Role:** Abstract base class for domain failures. Extends `Error`. `abstract` — must be subclassed; instantiating it directly is not possible.
- **Constructor:** `(message: string, code: string)` — `this.name` is set automatically to the subclass name via `this.constructor.name`.
- **Usage:** Define one named subclass per domain failure. The class name carries the ubiquitous language (`InsufficientFundsError`); `code` carries the external contract identifier for API mapping.

```typescript
class InsufficientFundsError extends DomainError {
  constructor() {
    super('Insufficient funds', 'INSUFFICIENT_FUNDS');
  }
}
```

---

## Application layer

### `Result` / `ResultError`

- **`Result`** — value class returned by `CommandBus.dispatch()`. Encapsulates success or expected failure.
- **`ResultError`** — shape of each failure entry: `{ code: string; description: string }`.
- **Factories:** `Result.ok()` for success; `Result.failed(errors)` for expected domain failures.
- **Guards:** `.isOk()` returns `true` on success; `.isFailed()` returns `true` on failure. `.errors` holds the failure list (empty array on success).
- **Convention:** use `Result` for expected domain failures at the application boundary. Infrastructure failures (timeouts, connection drops) should still propagate as exceptions.

```typescript
const result = await bus.dispatch(command);
if (result.isFailed()) {
  return res.status(422).json({ errors: result.errors });
}
res.status(204).send();
```

---

### `Command` / `CommandBus` / `CommandHandler`

- **`Command`** — abstract base class for command DTOs. Requires `protected abstract validate(): void` — TypeScript enforces the implementation. The subclass calls `this.validate()` at the end of its constructor, guaranteeing validation at construction time; `validate()` must throw `ValidationErrors` on invalid input. `extends Command`, not `implements Command`.
- **`CommandHandler<TCommand>`** — `handle(command: TCommand): Promise<void>`.
- **`CommandBus`** — `dispatch(command: Command): Promise<Result>`. The entry point for write operations.
- **Usage:** One command class and one handler per write use case. Commands carry intent and primitives — no domain objects at the port boundary when avoidable.
- **`CommandBusMiddleware`** — `(inner: CommandBus) => CommandBus`, the factory shape `CommandBusBuilder.use()` takes.

---

### `ValidationErrors` / `ValidationErrorDetail`

- **`ValidationErrors`** — `Error` subclass thrown by a `Command` or `Query` constructor: `new ValidationErrors(errors: ValidationErrorDetail[])`. `errors` holds every failure, and `message` joins their messages with `; `.
- **`ValidationErrorDetail`** — `{ code: string; message: string }`.
- **Not converted by the buses:** only `DomainError` becomes `Result.failed`. A `ValidationErrors` is thrown before `dispatch`/`ask` is called, so the entry point catches it (typically mapping to 400).

---

### `Maybe<T>`

- **Role:** Single immutable class that models presence (`Maybe.just(value)`) or absence (`Maybe.nothing()`). Lives in `queries.ts` — it is the return type of the query bus.
- **Guards:** `isJust()` narrows the type to `Maybe<T> & { readonly value: T }` via a type predicate, giving direct access to `.value` without `undefined`. `isNothing()` returns `boolean`.
- **Accessor:** `.value` is `T | undefined` — access it safely inside an `isJust()` block.
- **Convention:** use `Maybe.nothing()` for absence and for authorization failures (never reveal whether a resource exists to an unauthorized caller).

```typescript
const result = await queryBus.ask<BalanceData>(new GetBalanceQuery(id));
if (result.isNothing()) {
  return res.status(404).send();
}
return res.json(result.value);
```

---

### `Query` / `QueryBus` / `QueryHandler`

- **`Query`** — abstract base class for query DTOs. Same pattern as `Command`: requires `protected abstract validate(): void`; the subclass calls `this.validate()` at the end of its constructor; `validate()` must throw `ValidationErrors` on invalid input. Use a no-op body when no validation is needed. `extends Query`, not `implements Query`.
- **`QueryHandler<TQuery, T>`** — `handle(query: TQuery): Promise<Maybe<T>>`.
- **`QueryBus`** — `ask<T>(query: Query): Promise<Maybe<T>>`. Entry point for reads.
- **Usage:** One query class and one handler per read use case. Handlers return plain projection types — never domain entities.
- **`QueryBusMiddleware`** — `(inner: QueryBus) => QueryBus`, the factory shape `QueryBusBuilder.use()` takes.
- **No error mapping on the query side:** `RegistryQueryBus` does not convert `DomainError` to anything — a `DomainError` thrown in a query handler (for example by a value object built from an invalid id) propagates as an exception. Validate query input in the `Query` constructor.

---

### `DomainEventBusPublisher` / `DomainEventBusSubscriber` / `DomainEventBus`

- **`DomainEventBusPublisher`** — outbound port: `publish(events: ReadonlyArray<DomainEvent>): Promise<void>`. Injected into `DomainEventPublishingRepository`. Do **not** inject into command handlers.
- **`DomainEventBusSubscriber`** — subscription port: `subscribe(eventType, handler)`. Used in the composition root to register `DomainEventHandler` instances.
- **`DomainEventBus`** — extends both publisher and subscriber, adding `dispatch(): Promise<void>` (flush buffered events) and `discard(): void` (drop buffered events). `DeferredDomainEventBus` is the in-process implementation: its `dispatch()` also dispatches the events handlers publish while it runs, round after round, until the buffer stays empty (at most 10 rounds; beyond that it throws), and clears the buffer if a handler throws.

---

### `DomainEventBusContext`

- **Role:** Small interface the caller implements and injects into `DeferredDomainEventBus`: `{ current(): Map<string, DomainEvent> }`. `current()` returns the live, mutable buffer for whatever unit of work is presently active.
- **Responsibility split:** This package does not scope or own the buffer — the entry point that composes the bus (an API middleware, a Cloud Function wrapper, a subscriber/job) is responsible for making sure the right buffer is "current" when bus methods run, typically by backing the implementation with `node:async_hooks` `AsyncLocalStorage`. This library ships no concrete `DomainEventBusContext` implementation in `src/`, but `docs/examples/bank-account/infrastructure/async-local-domain-event-bus-context.ts` shows a complete `AsyncLocalStorage`-backed one, wired into the example's composition root by wrapping the command bus's entry point (`.use(...)`) in `context.run(...)`.
- **Non-breaking:** `DeferredDomainEventBus`'s `context` constructor parameter **defaults** to an internal single-buffer implementation — `new DeferredDomainEventBus()` (no argument) behaves exactly as it did before this parameter was added, so existing code keeps compiling and running unchanged. Passing an explicit `DomainEventBusContext` is how a caller opts into per-scope isolation.
- **Why it exists:** `DeferredDomainEventBus` used to hold a single instance-level buffer, which races when the same singleton is reused across concurrent async contexts (e.g. a warm serverless instance handling concurrent invocations). Injecting the buffer resolution moves that scoping decision to the caller, without forcing it on callers who don't need it.

---

### `DomainEventHandler<TEvent>`

- **Role:** Inbound port for reacting to domain events. Implemented in the application layer.
- **Method:** `handle(event: TEvent): Promise<void>`.
- **Usage:** One handler class per event type. Wiring (routing event names to handlers) is the responsibility of the consuming project's composition root — it is not prescribed by this package.

---

### `IntegrationEvent` / `BaseIntegrationEvent` / `IntegrationEventPublisher` / `IntegrationEventHandler`

- **`IntegrationEvent<TPayload>`** — outbound event contract crossing process/service boundaries: `{ readonly id: string; readonly type: string; readonly version: string; readonly occurredAt: Date; readonly aggregateId: string; readonly payload: TPayload; readonly correlationId: string; readonly causationId?: string; readonly metadata?: Record<string, string> }`. `TPayload` is bounded by `Record<string, unknown>` and **defaults to `Record<string, unknown>`** — referencing bare `IntegrationEvent` (no type argument) behaves exactly as before this generic was added, so existing code keeps compiling unchanged.
- **`BaseIntegrationEvent<TPayload>`** — abstract class implementing `IntegrationEvent<TPayload>`. Constructor: `(type: string, version: string, aggregateId: string, payload: TPayload, correlationId: string, causationId?: string, metadata?: Record<string, string>, id?: string, occurredAt?: Date)` — `id` defaults to `crypto.randomUUID()`, `occurredAt` defaults to `new Date()`. Same default-type-argument behavior as `IntegrationEvent` — `extends BaseIntegrationEvent` without a type argument is unchanged from before.
- **`IntegrationEventPublisher`** — outbound port: `publish(events: ReadonlyArray<IntegrationEvent>): Promise<void>`.
- **`IntegrationEventHandler<TEvent>`** — inbound port: `handle(event: TEvent): Promise<void>`.
- **Usage:** Extend `BaseIntegrationEvent<TPayload>` per integration event type with a typed payload alias to get compile-time typed access to `payload` in handlers, without a manual cast. Keep payload serializable (primitives only) — integration events cross process boundaries.

```typescript
type OrderCreatedPayload = { orderId: string; total: number };

class OrderCreated extends BaseIntegrationEvent<OrderCreatedPayload> {
  constructor(aggregateId: string, payload: OrderCreatedPayload, correlationId: string) {
    super('orders.order.created', '1', aggregateId, payload, correlationId);
  }
}

class OrderCreatedHandler implements IntegrationEventHandler<OrderCreated> {
  async handle(event: OrderCreated): Promise<void> {
    // event.payload.total is typed as number — no cast needed
  }
}
```

---

### `BackgroundTask` / `BaseBackgroundTask` / `TaskScheduler` / `TaskHandler`

- **`BackgroundTask<TPayload>`** — interface: `{ readonly id: string; readonly type: string; readonly payload: TPayload; readonly correlationId: string; readonly causationId?: string; readonly metadata?: Record<string, string> }`. `TPayload` is bounded by `Record<string, unknown>` and **defaults to `Record<string, unknown>`**, so existing code using bare `BackgroundTask` (or `extends BaseBackgroundTask`) keeps compiling unchanged — unlike `TypedDomainEvent`, this generic is optional.
- **`BaseBackgroundTask<TPayload>`** — abstract class implementing `BackgroundTask<TPayload>`. Constructor: `(type: string, payload: TPayload, correlationId: string, causationId?: string, metadata?: Record<string, string>, id?: string)` — `id` defaults to `crypto.randomUUID()`.
- **`TaskScheduler`** — outbound port: `schedule(task: BackgroundTask): Promise<void>`. Injected wherever a use case needs to enqueue background work.
- **`TaskHandler<T>`** — inbound port: `handle(task: T): Promise<void>`. Implemented per task type by the worker/consumer side.
- **Usage:** Extend `BaseBackgroundTask<TPayload>` per task type with a typed payload alias to get compile-time typed access to `payload` in `TaskHandler.handle()` — no manual cast needed. Omit the type argument (`extends BaseBackgroundTask`) when a task has no payload shape worth naming; it behaves exactly as before this generic was added.

```typescript
type SendWelcomeEmailPayload = { accountId: string; owner: string };

class SendWelcomeEmailTask extends BaseBackgroundTask<SendWelcomeEmailPayload> {
  constructor(payload: SendWelcomeEmailPayload, correlationId: string) {
    super('banking.send-welcome-email', payload, correlationId);
  }
}

class SendWelcomeEmailHandler implements TaskHandler<SendWelcomeEmailTask> {
  async handle(task: SendWelcomeEmailTask): Promise<void> {
    // task.payload.owner is typed as `string` — no cast required.
  }
}
```

---

## Infrastructure layer

### `RegistryCommandBus`

- **Role:** `CommandBus` implementation. Routes commands to handlers via an in-process registry keyed by command constructor.
- **Usage:** `register(CommandClass, handler)` to wire handlers; `dispatch(command)` to execute.
- **Behaviour:** a `DomainError` thrown by the handler becomes `Result.failed([{ code, description }])`; any other exception propagates. Dispatching a command with no registered handler throws.

---

### `RegistryQueryBus`

- **Role:** `QueryBus` implementation. Same registry pattern for queries.
- **Usage:** `register(QueryClass, handler)`; `ask(query)`.

---

### `TransactionalCommandBus`

- **Role:** `CommandBus` decorator. Wraps every dispatch in a `UnitOfWork` transaction (`createSession → dispatch → commit` or `rollback`).
- **Behaviour:**
  - `Result.ok()` → `commit()`. If `commit()` throws, `rollback()` then rethrow.
  - `Result.failed()` → `rollback()`; the failed `Result` is returned, not thrown. Writes made before the domain rejection are never persisted.
  - Exception → `rollback()` then rethrow.
- **Usage:** Pass any `CommandBus` and a `UnitOfWork` implementation. Because commands validate in their constructor, validation errors are always raised before `dispatch` is called — the transaction never opens for an invalid command.

---

### `DomainEventCoordinatorCommandBus`

- **Role:** `CommandBus` decorator. After the inner bus returns `Result.ok()` it calls `DomainEventBus.dispatch()`; after `Result.failed()` it calls `discard()`. An exception propagates without either call.
- **Usage:** Add it with `CommandBusBuilder.withDomainEventCoordination(domainEventBus)`. Without it, `DeferredDomainEventBus` only buffers: no domain event handler runs.

---

### `DomainEventPublishingRepository<ID, T>`

- **Role:** `Repository` decorator that publishes domain events after every `save`. Keeps use-case handlers free of event-publishing logic.
- **Usage:** Wrap any `Repository` implementation with a `DomainEventBusPublisher`. The decorator calls `publisher.publish(entity.getDomainEvents())` after the inner `save` completes. `deleteById` and `findById` delegate without side effects — if deletion has domain significance, model it as an aggregate operation and call `save` before (or instead of) `delete`.

```typescript
const publisher: DomainEventBusPublisher = new DeferredDomainEventBus(domainEventBusContext);
const repository = new DomainEventPublishingRepository(new BankAccountRepositoryImpl(), publisher);

// Handler stays clean — no event publishing, no knowledge of the bus:
class DepositMoneyHandler implements CommandHandler<DepositMoneyCommand> {
  constructor(private readonly repository: BankAccountRepository) {}

  async handle(command: DepositMoneyCommand): Promise<void> {
    const account = await this.repository.findById(new BankAccountId(command.accountId));
    if (!account) {
      throw new AccountNotFoundError(command.accountId);
    }
    const updated = account.deposit(new Money(command.amount, command.currency));
    await this.repository.save(updated); // decorator publishes events transparently
  }
}
```

**Note:** The inner repository's `save` should persist the aggregate in its reconstituted form (no domain events). See the `reconstitute` pattern in the `AggregateRoot` section.

---

### `CommandBusBuilder`

- **Role:** Fluent builder for assembling a `CommandBus` stack.
- **Methods:**
  - `.register(CommandClass, handler)` — wire a handler for a command type. Calling it multiple times with the same class overwrites the previous handler.
  - `.withTransaction(unitOfWork)` — add `TransactionalCommandBus`. Calling it multiple times nests multiple transaction layers.
  - `.withDomainEventCoordination(domainEventBus)` — add `DomainEventCoordinatorCommandBus`.
  - `.use(factory)` — add any custom `CommandBus` middleware.
  - `.build()` — return the assembled `CommandBus`.
- **Composition order:** declaration order determines the stack — the first declared step is outermost.

```typescript
const bus = new CommandBusBuilder()
  .register(OpenAccountCommand, new OpenAccountHandler(repo))
  .register(DepositMoneyCommand, new DepositMoneyHandler(repo))
  .withTransaction(unitOfWork)
  .withDomainEventCoordination(domainEventBus)
  .build();
```

With this stack, each dispatch:

1. Opens a transaction (`withTransaction`) — commits on `Result.ok()`, rolls back on `Result.failed()` (returning the failed `Result`), rolls back and rethrows on unexpected exception
2. Dispatches deferred domain events after the handler returns (`withDomainEventCoordination`)
3. Executes the handler (`registry`) — `DomainError` maps to `Result.failed`; other exceptions propagate

Validation happens at construction time — `new OpenAccountCommand(...)` throws `ValidationErrors` immediately if the input is invalid, before the command ever reaches the bus.

Declaring `.withDomainEventCoordination()` before `.withTransaction()` reverses the nesting: domain event handlers would then run after the commit, outside the transaction. When the `DeferredDomainEventBus` uses a scoped `DomainEventBusContext`, the step that opens the scope (`.use(...)`) goes first, so the coordinator runs inside it — see the example's `composition-root.ts`.

---

### `QueryBusBuilder`

- **Role:** Fluent builder for a `QueryBus`: `.register(QueryClass, handler)`, `.use(factory)` for `QueryBusMiddleware`, `.build()`. Same ordering rule as `CommandBusBuilder` (first declared is outermost). No transaction or event steps — queries have no side effects.

---

### `OutboxIntegrationEventPublisher` / `OutboxTaskScheduler`

- **Role:** Outbox-backed implementations of `IntegrationEventPublisher` and `TaskScheduler`. Each call only saves a record through a repository port; delivery is a separate process (see [Architecture](architecture.md), sections 2.5 Publisher and 2.7 Worker).
- **Ports you implement:**
  - `IntegrationEventOutboxRepository` — `save(event)`, `findPending(limit?)`, `markAsPublished(id)`, `markAsFailed(id, error)`; records are `IntegrationEventOutboxRecord`: `{ id, event, status: OutboxStatus ('pending' | 'published' | 'failed'), attempts, lastError?, createdAt, publishedAt? }`.
  - `TaskOutboxRepository` — `save(task)`, `findPending(limit?)`, `markAsDelivered(id)`, `markAsFailed(id, error)`; records are `TaskOutboxRecord`: `{ id, task, status ('pending' | 'delivered' | 'failed'), attempts, lastError?, createdAt, deliveredAt? }`. The status type isn't exported; use the literals.
- **Usage:** `new OutboxIntegrationEventPublisher(integrationEventOutboxRepository)` and `new OutboxTaskScheduler(taskOutboxRepository)`. The outbox repositories write to the same database, through the same `UnitOfWork` session, as the aggregate repositories — that is what makes the outbox atomic. The package ships no publisher or worker loop; `findPending`/`mark*` are the methods that loop uses.

---

## Testing

Exported from `@aseguragonzalez/ts-seedwork/testing`. Each double implements the port it replaces plus an exported spy interface (the type to declare a test variable with); every spy interface has `reset()`.

| Class                                      | Spy interface (extends the port)                                           | Members beyond the port                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `InMemoryRepository<TId, TAggregate>`      | `RepositorySpy<TId, TAggregate>` (`Repository<TId, TAggregate>`)           | `all`, `reset()`                                                                                                 |
| `DeferredDomainEventBusSpy`                | `DomainEventBusSpy` (`DomainEventBus`)                                     | `pending` (buffered, not yet dispatched), `reset()` (also drops the subscriptions)                               |
| `InMemoryIntegrationEventPublisher`        | `IntegrationEventPublisherSpy` (`IntegrationEventPublisher`)               | `published`, `reset()`                                                                                           |
| `InMemoryTaskScheduler`                    | `TaskSchedulerSpy` (`TaskScheduler`)                                       | `scheduled`, `register(taskType, handler)`, `executeScheduled()` (runs each task's handler by `type`), `reset()` |
| `InMemoryIntegrationEventOutboxRepository` | `IntegrationEventOutboxRepositorySpy` (`IntegrationEventOutboxRepository`) | `all`, `reset()`                                                                                                 |
| `InMemoryTaskOutboxRepository`             | `TaskOutboxRepositorySpy` (`TaskOutboxRepository`)                         | `all`, `reset()`                                                                                                 |

- **`InMemoryRepository` stores the aggregate as saved, events included.** Behind a `DomainEventPublishingRepository`, the next command that loads it publishes those events again. Subclass it and override `save` to store the `reconstitute`d form (as the example's `InMemoryBankAccountRepository` does), or use it only where events are not dispatched.
- **`InMemoryRepository` keys by `id.toString()`.** For a `ValueObject` id that is `ClassName(prop: value)`, so equal ids map to the same key; override `keyOf` for anything else.
