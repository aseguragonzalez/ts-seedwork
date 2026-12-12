---
type: llm
---

The files follow the package's architecture:

- The command extends `Command`, calls `this.validate()` at the end of its constructor and throws `ValidationErrors`.
- The handler implements `CommandHandler` with a `handle()` method that loads or creates the aggregate and calls `save`,
  with no business rules of its own.
- The aggregate extends `AggregateRoot`, raises a past-tense domain event built on `BaseDomainEvent` with
  `(aggregateId, payload)`, and returns new instances instead of mutating itself.
- Domain code imports nothing from the application or infrastructure folders, and the composition root sits outside
  the domain and application layers.
- The command bus is built with `CommandBusBuilder`, the repository is wrapped in `DomainEventPublishingRepository`,
  and `withDomainEventCoordination` is declared.
- The in-memory repository stores the aggregate without its pending events (a `reconstitute`-style factory or
  equivalent).
- Relative imports end in `.js`.
