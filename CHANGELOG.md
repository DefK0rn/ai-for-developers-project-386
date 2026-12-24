# Changelog

## 1.0.0 (2026-12-24)


### Features

* add landing page and booking placeholder ([c490565](https://github.com/DefK0rn/ai-for-developers-project-386/commit/c49056558fcc8ac543083cea952136f6d45f4a08))
* add production Dockerfile with PORT support ([#13](https://github.com/DefK0rn/ai-for-developers-project-386/issues/13)) ([b338caf](https://github.com/DefK0rn/ai-for-developers-project-386/commit/b338caf79d2a50c32d8cd02d2aac09e43dd822f0))
* **admin:** список бронирований, отмена и защита удаления типа события ([#20](https://github.com/DefK0rn/ai-for-developers-project-386/issues/20)) ([3afcda7](https://github.com/DefK0rn/ai-for-developers-project-386/commit/3afcda7663aea80112e2116fd130b43e2cfbcb83))
* **api:** добавить контракт списка типов событий ([#14](https://github.com/DefK0rn/ai-for-developers-project-386/issues/14)) ([ee96984](https://github.com/DefK0rn/ai-for-developers-project-386/commit/ee96984c146f788906b6c5a2e32732c59f7a49e8))
* **backend:** добавить SQLite-хранилище и список типов событий ([#14](https://github.com/DefK0rn/ai-for-developers-project-386/issues/14)) ([49b02f5](https://github.com/DefK0rn/ai-for-developers-project-386/commit/49b02f5457cb06ea5ea5ba9c42d8460f31f94c47))
* **booking:** создание бронирования гостем и подтверждение ([#18](https://github.com/DefK0rn/ai-for-developers-project-386/issues/18)) ([d55bf77](https://github.com/DefK0rn/ai-for-developers-project-386/commit/d55bf77d20d918a95c887ce90ae396e8be45a6c4))
* **frontend:** загружать типы событий на странице записи ([#14](https://github.com/DefK0rn/ai-for-developers-project-386/issues/14)) ([85de059](https://github.com/DefK0rn/ai-for-developers-project-386/commit/85de059bcac50fe626e05b50c7878c2ecc8f721d))
* implement booking flow and admin schedule ([e7b9a0b](https://github.com/DefK0rn/ai-for-developers-project-386/commit/e7b9a0bf3b76f58e359cabfbe5657bce0e8b5eeb))
* **owner:** доступ Владельца и управление типами событий ([#16](https://github.com/DefK0rn/ai-for-developers-project-386/issues/16)) ([6eff8b9](https://github.com/DefK0rn/ai-for-developers-project-386/commit/6eff8b96a603d10af97f6752893f852f8ef372de))
* **slots:** рабочие часы, часовой пояс и слоты на 14 дней ([#17](https://github.com/DefK0rn/ai-for-developers-project-386/issues/17)) ([4409f7d](https://github.com/DefK0rn/ai-for-developers-project-386/commit/4409f7d125c8912179e820ff930cf55e32c09cb6))


### Bug Fixes

* **e2e:** install missing Playwright browser libraries locally ([#21](https://github.com/DefK0rn/ai-for-developers-project-386/issues/21)) ([f20fc5b](https://github.com/DefK0rn/ai-for-developers-project-386/commit/f20fc5bf1d786e82a05ed48b999611dac61fd128))


### Documentation

* add live deployment URL, MCP setup and storage limits to README ([76ba381](https://github.com/DefK0rn/ai-for-developers-project-386/commit/76ba381504bb1985a3b65f58cc87cc1e78eea445))
* add ticket reference and generated paths rules to AGENTS.md ([3274425](https://github.com/DefK0rn/ai-for-developers-project-386/commit/32744259c6c6dccbd44862b69a2e0f773ed8fba2))
* зафиксировать API-контракт бронирования ([40fb076](https://github.com/DefK0rn/ai-for-developers-project-386/commit/40fb0764a21fc387ae71fa320011d59fe6cbb957))
* зафиксировать валидацию типов событий и отмену брони ([4150e25](https://github.com/DefK0rn/ai-for-developers-project-386/commit/4150e25c33894b57da442ff6fe1fdb72216427aa))
* зафиксировать границы API- и E2E-тестов ([916deed](https://github.com/DefK0rn/ai-for-developers-project-386/commit/916deed37623082370fe6758218e16423c13b59c))
* зафиксировать границы окна записи ([4cc22fb](https://github.com/DefK0rn/ai-for-developers-project-386/commit/4cc22fbf086dec40eb74f7e3406a11602feed171))
* зафиксировать защиту брони от пересечений ([d478129](https://github.com/DefK0rn/ai-for-developers-project-386/commit/d47812953b8005c1d8697c25e74b8f51f80d89f8))
* зафиксировать модель данных бронирования ([5e41e96](https://github.com/DefK0rn/ai-for-developers-project-386/commit/5e41e96ad85b13610ea0b649c2734db0a5821206))
* зафиксировать правила генерации слотов ([4447105](https://github.com/DefK0rn/ai-for-developers-project-386/commit/44471057648b479384b80dcb224757e68b43929b))
* зафиксировать рабочие часы и часовой пояс Владельца ([57eb328](https://github.com/DefK0rn/ai-for-developers-project-386/commit/57eb3287ce7b86c2ac24d3cce2568ebf6eab2e2f))
* зафиксировать состав бронирования и список встреч ([133aa52](https://github.com/DefK0rn/ai-for-developers-project-386/commit/133aa52a58b4fe2e34096e2247d6aeab09a1682c))
* зафиксировать ссылки и доступ к админской части ([2b11940](https://github.com/DefK0rn/ai-for-developers-project-386/commit/2b11940aec64438265741167248b30bf00596e9c))
* зафиксировать сценарий Гостя на Странице записи ([1809db4](https://github.com/DefK0rn/ai-for-developers-project-386/commit/1809db44aa3513841259af7bd227896e3362669b))
* описать локальный запуск и переменные окружения ([#14](https://github.com/DefK0rn/ai-for-developers-project-386/issues/14)) ([7214352](https://github.com/DefK0rn/ai-for-developers-project-386/commit/72143526644f030ee0861450dc3721547447c5a2))


### Continuous Integration

* настроить release-please ([#15](https://github.com/DefK0rn/ai-for-developers-project-386/issues/15)) ([0257bd1](https://github.com/DefK0rn/ai-for-developers-project-386/commit/0257bd1245f75562fa32015d255d045412e5e6c5))


### Tests

* **api:** cover partial overlap of bookings with different durations ([#19](https://github.com/DefK0rn/ai-for-developers-project-386/issues/19)) ([4413bfb](https://github.com/DefK0rn/ai-for-developers-project-386/commit/4413bfbb9f9bb86a7e6475ca29815227a14219c1))
* **api:** прямые HTTP-тесты конфликтов, примыкания и гонки бронирований ([#19](https://github.com/DefK0rn/ai-for-developers-project-386/issues/19)) ([95bf0d3](https://github.com/DefK0rn/ai-for-developers-project-386/commit/95bf0d3e514be568f2d9dfceb059be3155dd3f35))
* assert landing advantages and deduplicate render setup ([260aab7](https://github.com/DefK0rn/ai-for-developers-project-386/commit/260aab7c652ce9f5860b81726d268b38db950be9))
* **e2e:** браузерные E2E-сценарии гостя и владельца ([#21](https://github.com/DefK0rn/ai-for-developers-project-386/issues/21)) ([279af84](https://github.com/DefK0rn/ai-for-developers-project-386/commit/279af84349c12a8fc79b157429bf2a6d5ce55969))


### Chores

* configure Render MCP server in opencode.json ([7d6796d](https://github.com/DefK0rn/ai-for-developers-project-386/commit/7d6796d8e5345eef01e09c2328394bf13720b744))
* ignore dependencies and build artifacts ([8b7d506](https://github.com/DefK0rn/ai-for-developers-project-386/commit/8b7d5066980d09a6e0ee312c535357c3fe347363))
* initialize project skeleton with mise, fastapi, vite and typespec ([a48da7a](https://github.com/DefK0rn/ai-for-developers-project-386/commit/a48da7a4ba2c990428e36f1b397563a72646ebba))
* install and configure mattpocock engineering skills ([f7596b4](https://github.com/DefK0rn/ai-for-developers-project-386/commit/f7596b42dcc73b047901c12ea51cf7672b2ca938))
