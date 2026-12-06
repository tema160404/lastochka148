# Ласточка — iOS-приложение

Демо-мессенджер, обёрнутый в нативное iOS-приложение через Capacitor.
Веб-часть лежит в `www/index.html`, Xcode-проект — в `ios/App`.

## Получить .ipa без Mac (GitHub Actions)

1. Создайте репозиторий на GitHub и загрузите туда эту папку.
2. Откройте вкладку **Actions** → «Сборка iOS (.ipa)» → **Run workflow**
   (сборка также запускается при каждом push в `main`).
3. Через 5–10 минут скачайте артефакт **Lastochka-ipa** со страницы запуска.

Файл собран **без подписи**. Чтобы поставить его на iPhone, подпишите его своим
Apple ID при установке — например, через Sideloadly или AltStore (бесплатный
Apple ID: приложение работает 7 дней, затем переустановка).

## Собрать на своём Mac

```bash
npm install
npx cap sync ios
npx cap open ios   # откроется Xcode
```

В Xcode: App → Signing & Capabilities → выберите свою команду (Team),
подключите iPhone и нажмите Run. Для .ipa: Product → Archive → Distribute App.

## Изменить приложение

Правьте `www/index.html`, затем `npx cap copy ios`.
Идентификатор приложения — `app.lastochka.messenger` в `capacitor.config.json`.
