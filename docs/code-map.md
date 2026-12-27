# Карта кода

Навигация по механикам, не описание реализации. Якоря — имена символов, компонентов и обработчиков; номера строк намеренно не используются.

## Архитектура

- `src/main.tsx` — React-приложение: экраны, состояние, настройки, создание и восстановление партии, мост к движку.
- `src/game.ts` → `game()` — экземпляр игрового движка Canvas 2D; большинство его функций вложены в `game()`. Возвращает методы управления и `destroy()`.
- `src/library.ts` — IndexedDB, изображения, миниатюры, партии, миграции.
- `src/style.css` — стили экранов и адаптивная раскладка; игровые детали рисуются на Canvas, не в DOM.

## Игровой движок

| Задача | Файл и якоря | Тесты |
|---|---|---|
| Форма деталей, сопряжённые кривые, вариации выступов | `cut.ts`: `cut`, `seam`, `geometryPadding`; `profiles.ts`: `profiles`; `assets/profiles-v4.svg`, `scripts/normalize-profiles.mjs` | `geometry.mjs` |
| Объём и внешний вид деталей | `cut.ts`: `bevel`; `game.ts`: `paintSprite`; `colors.ts`: `boardPalette` | `geometry.mjs`, `gestures.mjs` |
| Размер рабочего пространства и размещение | `workspace.ts`: `Group`, `imageMargins`, `createWorkspace`, `scatter`, `clamp` | `workspace.mjs` |
| Сцепление, угловые якоря, фиксация групп, допуск | `assembly.ts`: `connect`, `initializeAnchors`, `isCorner`, `validSnapTolerance`; `game.ts`: `finish` | `assembly.mjs`, `gestures.mjs` |
| Свечение при соединении | `assembly.ts`: `connectionWave`; `game.ts`: `finish`, `render`, `paint` | `assembly.mjs`, `gestures.mjs` |
| Камера, зум, панорамирование, поворот экрана | `camera.ts`: `resizeCamera`, `transformCamera`, `pinch`, `imageFitScale`, `workspaceFitScale`, `clampCameraToWorkspace`, `constrainResizedCamera`; `game.ts`: `fit`, `zoom`, `resize`, `top.onwheel`, `top.onpointermove` | `camera.mjs`, `gestures.mjs` |
| Захват детали мышью/пальцем, хитбоксы | `hit.ts`: `pickGroup`, `pickContours`, `nearestContour`, `validTouchTolerance`, `validMouseTolerance`; `game.ts`: `top.onpointerdown`, `pickPocket`, `cancelDrag` | `hit.mjs`, `gestures.mjs` |
| Производительность и растровое качество | `raster.ts`: `rasterDimensions`, `autoRasterBudget`, `validRasterQuality`, `validRasterBudget`; `game.ts`: `paintSprite`, `rebuildRaster`, `visibleSprite`, `render`, `request` | `raster.mjs`, `gestures.mjs`, `raster.browser.mjs` |
| Упрощённая отрисовка при движении камеры | `overview.ts`: `overviewRaster`, `overviewMinimumPieces`; `game.ts`: `scheduleOverview`, `buildOverview`, `drawOverview`, `invalidateOverview`, `requestCamera` | `raster.mjs`, `gestures.mjs` |
| Фильтр краёв, сбор одиночных деталей в карман | `game.ts`: `setEdgesOnly`, `visible`, `refreshPocket`, `report`, `collectPocket`, `canPocket`; `workspace.ts`: `createWorkspace` | `workspace.mjs`, `gestures.mjs` |

## Карман деталей

| Задача | Файл и якоря | Тесты |
|---|---|---|
| Положение, размер, столбцы, плотность | `pocket.ts`: `resolvePocketPosition`, `pocketMetrics`, `pocketLayout`, `maxPocketWidth`; `main.tsx`: `persistPocketResize`, `changePocketSize`, `effectivePocketWidth`; `game.ts`: `currentPocketLayout`, `thumbnailMetrics`, `reportPocketPitch` | `pocket.mjs`, `side-pocket.browser.mjs` |
| Прокрутка, различение прокрутки и захвата, инерция | `game.ts`: `pocket.onpointerdown`, `pocket.onpointermove`, `pocket.onpointerup`, `pocket.onwheel`, `pocket.onkeydown`, `scrollPocket`, `paintPocket`; `pocket.ts`: `pocketGestureAxes`, `clampPocketScroll`, `pocketReleaseVelocity`, `pocketFlingStep` | `gestures.mjs`, `pocket.mjs`, `pocket.browser.mjs` |
| Анимация освобождения и вставки слотов | `game.ts`: `refreshPocket`, `visualPocketCell`, `paintPocket`; `pocket.ts`: `reflowPocketMotion`, `pocketMotionAt` | `pocket.mjs`, `gestures.mjs` |
| Бесшовное перемещение между полем и карманом | `game.ts`: `transferPose`, `paintTransfer`, `moveTransfer`, `placePocketDrag`, `returnToPocket`, `droppingInPocket`; `transfer.ts`: `transferScale`, `transferDistance`; `pocket.ts`: `isPocketDrop`, `pocketInsertionIndex` | `transfer.mjs`, `gestures.mjs`, `transfer.browser.mjs` |
| Сохранение позиции и порядка | `game.ts`: `getPocketAnchor`, `notifyPocketAnchor`, `refreshPocket`, `returnToPocket`; `pocket.ts`: `pocketScrollForIndex`, `reflowPocketScroll`; `main.tsx`: `checkpoint`, `onPocketAnchorChange`; `library.ts`: `Party.pocketAnchor`, `PartyState.groups` | `pocket.mjs`, `gestures.mjs` |

## Экраны и сохранения

| Задача | Файл и якоря | Тесты |
|---|---|---|
| Галерея, список партий, завершённые партии | `gallery.tsx`: `LibraryScreen`, `renderParty`, `Thumb`, `ImageThumb`; CSS: `.library-grid`, `.completed-parties` | `library.browser.mjs` |
| Импорт файлов, папок, URL, буфера, drag-and-drop | `add-images.tsx`: `AddImages`, `accept`, `paste`, `fromUrl`; `image-import.ts`: `clipboardImages`, `imageFromUrl`, `isImageFile`; `main.tsx`: `upload`; `gallery.tsx`: `LibraryScreen` | `import.browser.mjs`, `library.browser.mjs` |
| Сюрприз, перемешивание и скрытие оригинала | `surprise.ts`: `SurpriseMode`, `shuffled`, `paintPreview`, `mosaicCanvas`, `formatMegapixels`, `imageSurpriseMode`; `library.ts`: `describeImage`, `nextSurpriseNumber`; `gallery.tsx`: `Thumb`; `main.tsx`: `surpriseImport`, `Session.surprise` | `surprise.mjs`, `surprise.browser.mjs` |
| Выбор сложности, пропорции, рельеф сетки | `grid.ts`: `gridsFor`, `nearestGrid`, `paintGridRelief`; `grid-picker.tsx`: `GridPicker`; `main.tsx`: `Preview`, `selectImage`, `chosen`; CSS: `.setup-preview` | `grid.mjs`, `grid-picker.browser.mjs` |
| Старт, возобновление, выход, перезапуск | `main.tsx`: `App`, `Session`, `resume`, `home`, `restartGame`; эффект с вызовом `game()` | `library.browser.mjs`, `completion.browser.mjs` |
| Процент готовности и финальный экран | `progress.ts`: `assemblyProgress`, `progressTarget`, `progressPercent`, `legacyProgress`; `main.tsx`: `completionTimer`, `setResult` | `progress.mjs`, `completion.browser.mjs` |
| Время игры | `play-time.ts`: `playClock`, `formatPlayTime`; `main.tsx`: `checkpoint`, `syncVisibility` | `play-time.mjs`, `completion.browser.mjs` |
| Сохранение, загрузка, удаление, совместимость | `library.ts`: `GalleryImage`, `Party`, `PartyState`, `loadLibrary`, `migrateLegacy`, `saveParty`, `savePartyMetadata`, `openParty`, `deleteImage`, `deleteParty`; `main.tsx`: `lastSave`, `checkpoint`, `askDeleteImage`, `confirmDelete` | `library.browser.mjs`, `progress.mjs` |
| Настройки и уведомления | `settings.ts`: `settings`, `settingAtom`, `numberSettingAtom`, `settingsWriteErrors`; `main.tsx`: функции `changeBackground`, `changePocket`, `changePocketSize`, `changeRasterQuality`, `changeRasterBudget`, `changeTouchTolerance`, `changeMouseTolerance`, `changeSnapTolerance`, `warn`; `modal.tsx`: `Modal`; `icons.tsx`: `GameIcon` | `settings.mjs`, `gestures.mjs`, `library.browser.mjs` |
| PWA, обновление без потери партии | `vite.config.ts`: `VitePWA`; `update.ts`: `useAppUpdate`, `check`, `apply`; `game.ts`: `prepareForUpdate`; `public/update-bridge.js` | `update.browser.mjs` |
| Android «Поделиться» | `vite.config.ts`: `share_target`; `public/share-target.js`: `receiveSharedImages`; `library.ts`: `importSharedImages`; `main.tsx`: обработка параметров `shared` и `share-error` | `import.browser.mjs` (веб-часть) |

В таблицах имена модулей без каталога означают файлы в `src/`, если не указан иной путь; тесты — в `tests/`.

## Инварианты и точки сопряжения

- `game()` владеет изменяемыми группами и Canvas-кэшами. `report()` сообщает React состояние; `saveParty()` копирует данные перед записью. Не превращать каждый кадр анимации в React-render или запись IndexedDB.
- `Group.ids` — номера деталей; `x/y` — смещение группы; `locked` — фиксация; `inPocket` — хранение одиночной детали в кармане. Порядок групп определяет порядок в кармане. `pocketAnchor` — ID первой видимой детали, не пиксельное смещение.
- `Party.seed` и `Party.geometry` определяют воспроизводимую нарезку. Новый профиль требует новой версии геометрии; старые версии должны остаться доступными.
- Прогресс хранится в числе выполненных соединений, не размере крупнейшей группы. Завершение — достижение `progressTarget`.
- Настройки приложения — Jotai (синхронный localStorage, прежние ключи). Изображения и партии — IndexedDB (`gallery-meta:`, `gallery-data:`, `party-meta:`, `party-data:`). Миграции загрузки находятся в `loadLibrary`.
- Сюрприз не должен раскрывать оригинал раньше завершения. Скрытый режим не должен строить миниатюру по цветам изображения.

## Проверки и публикация

- `npm test` — автоматические тесты логики и симуляции Canvas/жестов.
- `npm run build` — TypeScript + Vite + service worker, результат в `dist/`.
- Браузерные тесты `tests/*.browser.mjs` используют Playwright Core и доступный Chromium (`CHROMIUM_PATH`); запустить Vite и передать тесту URL приложения. Точный диапазон проверок — в самом тесте.
- Версия приложения — `package.json` и `package-lock.json`. GitHub Pages — `.github/workflows/pages.yml`; публикация выполняется при push в `main`.

Обновлять только затронутые строки этой карты при изменении структуры кода.
