# @aseguragonzalez/ts-seedwork

[![CI](https://github.com/aseguragonzalez/ts-seedwork/actions/workflows/ci.yml/badge.svg)](https://github.com/aseguragonzalez/ts-seedwork/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/aseguragonzalez/ts-seedwork/branch/main/graph/badge.svg)](https://codecov.io/gh/aseguragonzalez/ts-seedwork)
[![npm version](https://img.shields.io/npm/v/@aseguragonzalez/ts-seedwork.svg)](https://www.npmjs.com/package/@aseguragonzalez/ts-seedwork)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js >=22](https://img.shields.io/node/v/%40aseguragonzalez%2Fts-seedwork)](https://nodejs.org/)

DDD and CQRS building blocks for TypeScript/Node applications.

Provides base classes and interfaces for the domain, application, and infrastructure layers of a domain-driven design. Zero runtime dependencies.

## Goal

- **Unify patterns:** All domain and application code extends or implements SeedWork abstractions, keeping the codebase consistent and predictable.
- **Keep the domain pure:** Domain types depend only on SeedWork domain types; no framework or infrastructure in the domain layer.
- **Clear boundaries:** Application use cases are expressed as command handlers (writes) and query handlers (reads), with primitives-only DTOs at the port boundary.

## Installation

### From npm

```bash
npm install @aseguragonzalez/ts-seedwork
```

### Pre-release versions

Pre-release builds are published from pull request branches for integration testing. Install by tag:

```bash
npm install @aseguragonzalez/ts-seedwork@pr-42
```

Or by exact version (shown in the workflow's Job Summary after publishing):

```bash
npm install @aseguragonzalez/ts-seedwork@0.0.0-pr-42.7
```

Pre-release dist-tags are removed automatically when the pull request closes. See [CONTRIBUTING.md](https://github.com/aseguragonzalez/ts-seedwork/blob/main/.github/CONTRIBUTING.md) for how to publish one.

## How to use

See [Getting Started](docs/getting-started.md) for a step-by-step walkthrough: define a value object, build an aggregate root, create a command handler, and wire a bus.

The [Component Reference](docs/component-reference.md) covers every class and interface in detail.

## Claude Code plugin

This repository is also a Claude Code plugin marketplace. Its `ts-seedwork` plugin adds a skill that tells Claude which of the guides and example files shipped in `node_modules/@aseguragonzalez/ts-seedwork/docs` to read when it adds a command, query, event, task or repository, including in a repository with no code yet.

A product repository declares it in its committed `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "ts-seedwork": {
      "source": { "source": "github", "repo": "aseguragonzalez/ts-seedwork" }
    }
  },
  "enabledPlugins": {
    "ts-seedwork@ts-seedwork": true
  }
}
```

The settings apply once the folder is trusted. Each clone installs the plugin once:

```bash
claude plugin install ts-seedwork@ts-seedwork --scope project
```

Or, interactively: `/plugin install ts-seedwork --marketplace aseguragonzalez/ts-seedwork`.

The skill reads the docs from the installed package, so they match the version the repository depends on. Its eval suite is in `claude-plugin/evals/` (`claude plugin eval ./claude-plugin --scaffold --allow-tools Write Edit`; it runs each case with and without the plugin).

## What's included

| Layer                                                | Components                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shared**                                           | `Logger`                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Domain**                                           | `Entity`, `AggregateRoot`, `ValueObject`, `BaseDomainEvent`, `Repository`, `UnitOfWork`, `DomainError`                                                                                                                                                                                                                                                                                                        |
| **Application**                                      | `Command`/`CommandBus`/`CommandHandler`, `Query`/`QueryBus`/`QueryHandler`, `Result`, `Maybe`, `ValidationErrors`, `DomainEventBusPublisher`/`DomainEventBusSubscriber`/`DomainEventBus`, `DomainEventBusContext`, `DomainEventHandler`, `IntegrationEvent`/`BaseIntegrationEvent`/`IntegrationEventHandler`/`IntegrationEventPublisher`, `BackgroundTask`/`BaseBackgroundTask`/`TaskScheduler`/`TaskHandler` |
| **Infrastructure**                                   | `RegistryCommandBus`, `RegistryQueryBus`, `TransactionalCommandBus`, `DomainEventCoordinatorCommandBus`, `DeferredDomainEventBus`, `DomainEventPublishingRepository`, `CommandBusBuilder`, `QueryBusBuilder`, `OutboxIntegrationEventPublisher`, `OutboxTaskScheduler`                                                                                                                                        |
| **Testing** (`@aseguragonzalez/ts-seedwork/testing`) | `InMemoryRepository`, `DeferredDomainEventBusSpy`, `InMemoryIntegrationEventPublisher`, `InMemoryTaskScheduler`, `InMemoryIntegrationEventOutboxRepository`, `InMemoryTaskOutboxRepository`                                                                                                                                                                                                                   |

## Built with

- **TypeScript** 6
- **Node.js** 22
- **Jest** 30 + **@swc/jest** for tests
- **ESLint** 10 for linting
- **Prettier** 3 for formatting
- **Husky** + **commitlint** for pre-commit hooks
- **semantic-release** for automated versioning and changelog

## Development

If you plan to contribute, read [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the full setup guide, architecture principles, and pull request process.

| Task              | Command                                                                               |
| ----------------- | ------------------------------------------------------------------------------------- |
| Install deps      | `npm ci`                                                                              |
| Full quality gate | `npm run lint && npm run format:check && npm run type:check && npm run test:coverage` |
| Tests             | `npm test`                                                                            |
| Tests (coverage)  | `npm run test:coverage`                                                               |
| Build             | `npm run build`                                                                       |

## Documentation

Comprehensive guides are available in the [`docs/`](docs/) directory:

- [Getting Started](docs/getting-started.md)
- [Component Reference](docs/component-reference.md)
- [Best Practices](docs/best-practices.md)
- [Coding Standards](docs/coding-standards.md)
- [Architecture](docs/architecture.md)
- [Changelog](CHANGELOG.md)

A complete [Bank Account example](docs/examples/bank-account/) demonstrates all patterns end-to-end.

### Run docs locally

The documentation site is built with [VitePress](https://vitepress.dev). After installing dependencies (`npm ci`):

| Task                     | Command                |
| ------------------------ | ---------------------- |
| Start dev server         | `npm run docs:dev`     |
| Build static site        | `npm run docs:build`   |
| Preview production build | `npm run docs:preview` |

`npm run docs:dev` starts a hot-reloading server at `http://localhost:5173` — edit any file under `docs/` and the browser refreshes instantly.

## Requirements

- Node.js 22+
- TypeScript 6+

## Contributing

See [CONTRIBUTING.md](https://github.com/aseguragonzalez/ts-seedwork/blob/main/.github/CONTRIBUTING.md).

## References

This package draws on the following literature and on the experience of building solid, scalable, and maintainable systems in different stacks (PHP, C#, Python, TypeScript).

- Eric Evans, _Domain-Driven Design: Tackling Complexity in the Heart of Software_ [1]
- Vaughn Vernon, _Implementing Domain-Driven Design_ [2]
- Robert C. Martin, _Clean Architecture: A Craftsman's Guide to Software Structure and Design_ [3]
- .NET Microservices: Architecture for Containerized .NET Applications [4]
- Architecture Patterns with Python, Harry Percival & Bob Gregory [5]

## License

[MIT](LICENSE)

[1]: https://www.amazon.es/Domain-Driven-Design-Tackling-Complexity-Software/dp/0321125215
[2]: https://www.amazon.es/Implementing-Domain-Driven-Design-Vaughn-Vernon/dp/0321834577
[3]: https://www.amazon.es/Clean-Architecture-Craftsmans-Software-Structure/dp/0134494164
[4]: https://learn.microsoft.com/en-us/dotnet/architecture/microservices/
[5]: https://www.oreilly.com/library/view/architecture-patterns-with/9781492052197/
