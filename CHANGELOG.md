## [1.7.2](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.7.1...v1.7.2) (2026-12-13)

### Bug Fixes

* publish integration events only from domain event handlers and let tasks be scheduled where needed ([#223](https://github.com/aseguragonzalez/ts-seedwork/issues/223)) ([5929ac1](https://github.com/aseguragonzalez/ts-seedwork/commit/5929ac12cb1e7ee407e846a11dbdeb0d8c3c57b4))

## [1.7.1](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.7.0...v1.7.1) (2026-12-13)

### Bug Fixes

* state where integration events and tasks are published, with the command handler exception ([#221](https://github.com/aseguragonzalez/ts-seedwork/issues/221)) ([bad85fd](https://github.com/aseguragonzalez/ts-seedwork/commit/bad85fd6a5e48fa0e2e8ead508ff4d48f71f1c6d))

# [1.7.0](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.6.2...v1.7.0) (2026-12-12)

### Features

* ship the docs and the bank-account example in the npm package ([#218](https://github.com/aseguragonzalez/ts-seedwork/issues/218)) ([f2caab3](https://github.com/aseguragonzalez/ts-seedwork/commit/f2caab366c4984296c647e5dee995050607f3931))

## [1.6.2](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.6.1...v1.6.2) (2026-10-11)


### Bug Fixes

* **deps-dev:** resolve high and critical audit advisories in handlebars, vue and source-map-js ([#159](https://github.com/aseguragonzalez/ts-seedwork/issues/159)) ([c41ddb3](https://github.com/aseguragonzalez/ts-seedwork/commit/c41ddb335b57240ee67a8caa57b5563787aa56e6))
* roll back the unit of work when a command returns a failed result ([#161](https://github.com/aseguragonzalez/ts-seedwork/issues/161)) ([ed01b43](https://github.com/aseguragonzalez/ts-seedwork/commit/ed01b4306389c52f9ecb89edbab2c28f4c79d367))

## [1.6.1](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.6.0...v1.6.1) (2026-10-04)


### Bug Fixes

* dispatch domain events published by handlers during DeferredDomainEventBus.dispatch ([#152](https://github.com/aseguragonzalez/ts-seedwork/issues/152)) ([2c30642](https://github.com/aseguragonzalez/ts-seedwork/commit/2c306423b4a6d1c4a62e4ab41f7b9bc672de0b99))

# [1.6.0](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.5.0...v1.6.0) (2026-08-15)


### Bug Fixes

* **deps-dev:** bump mermaid/dompurify to patched versions ([#105](https://github.com/aseguragonzalez/ts-seedwork/issues/105)) ([c151e83](https://github.com/aseguragonzalez/ts-seedwork/commit/c151e8318d246cd5a4345692c27a2dd53dbd4f7c))
* **deps-dev:** bump transitive nanoid to patch GHSA-2v37-7h3g-55p8 ([#111](https://github.com/aseguragonzalez/ts-seedwork/issues/111)) ([7e99984](https://github.com/aseguragonzalez/ts-seedwork/commit/7e9998406dd2e6db28dcb68f0fce00e2991a1f35))


### Features

* scope DeferredDomainEventBus buffer via injected DomainEventBusContext ([#125](https://github.com/aseguragonzalez/ts-seedwork/issues/125)) ([9f0a1ca](https://github.com/aseguragonzalez/ts-seedwork/commit/9f0a1ca4f27dd42aa5a0c1366b875ab87cb21ffa))

# [1.5.0](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.4.0...v1.5.0) (2026-07-26)


### Features

* add typed payload generic to IntegrationEvent ([#86](https://github.com/aseguragonzalez/ts-seedwork/issues/86)) ([681edaa](https://github.com/aseguragonzalez/ts-seedwork/commit/681edaadd13840f49a6f21540acf1df7e6eb5a43))

# [1.4.0](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.3.2...v1.4.0) (2026-07-26)


### Features

* add typed payload generic to BackgroundTask ([#87](https://github.com/aseguragonzalez/ts-seedwork/issues/87)) ([9884978](https://github.com/aseguragonzalez/ts-seedwork/commit/9884978d649c5f7cb84c4870a2c48743b0068799))

## [1.3.2](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.3.1...v1.3.2) (2026-07-24)


### Bug Fixes

* **ci:** scope quality workflow secrets to CODECOV_TOKEN only ([#67](https://github.com/aseguragonzalez/ts-seedwork/issues/67)) ([3aea422](https://github.com/aseguragonzalez/ts-seedwork/commit/3aea4228d317bb38ce17b1dcf72a0259ae19f017))

## [1.3.1](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.3.0...v1.3.1) (2026-07-24)


### Bug Fixes

* **deps:** resolve high-severity npm audit findings in dev dependencies ([#69](https://github.com/aseguragonzalez/ts-seedwork/issues/69)) ([56371f0](https://github.com/aseguragonzalez/ts-seedwork/commit/56371f02d2debdb9535fb5a1ff7f6e1fd0d94716)), closes [hi#severity](https://github.com/hi/issues/severity)

# [1.3.0](https://github.com/aseguragonzalez/ts-seedwork/compare/v1.2.0...v1.3.0) (2026-05-27)


### Features

* **ci:** migrate npm publishing to OIDC and fix Dependabot CI ([#40](https://github.com/aseguragonzalez/ts-seedwork/issues/40)) ([33ca416](https://github.com/aseguragonzalez/ts-seedwork/commit/33ca4168a05964f8eb7c40a99de9386b78cfe2bc))
