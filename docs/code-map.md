# Карта кода

Навигация по механикам, не описание реализации. Якоря — имена символов, компонентов и обработчиков; номера строк намеренно не используются.

Причины решений и сценарии регрессий: [производительность и память](performance.md), [игровой UX и архитектура](design-decisions.md).

## Архитектура

- `src/app/App.tsx` — координатор React: навигация, запуск партии и связывание хуков; `src/main.tsx` — точка входа.
- `src/engine/game.ts` → `game()` — экземпляр игрового движка Canvas 2D; большинство его функций вложены в `game()`. Возвращает методы управления и `destroy()`.
- `src/library/storage/library.ts` — IndexedDB, изображения, миниатюры, партии, миграции.
- `src/ui/` — React-компоненты по областям: `header`, `board`, `library`, `import`, `setup`, `settings`, `dialogs`, `update`, `shared`. CSS Modules лежат рядом; `src/app/global.css` содержит только общие правила и переменные.
- `src/app/settings/` — настройки и адаптер Jotai ↔ движок; `src/app/session/use-game-session.ts` — время, жизненный цикл движка и сохранение партии; `src/app/library/use-library.ts` — состояние галереи, импорт, загрузка и удаление; `src/app/pwa/` — обновления. `src/library/images/` и `src/library/import/` — работа с изображениями.
- `engine` не зависит от React, `ui` получает состояние и действия от `App`; игровая графика рисуется на Canvas. Чистые междоменные утилиты — в `src/shared/`. Тесты логики `*.test.mjs`, сценарии браузера `*.browser.mjs` находятся в соответствующих каталогах.

## Игровой движок

| Задача | Файл и якоря | Тесты |
|---|---|---|
| Форма деталей, сопряжённые кривые, вариации выступов | `engine/geometry/cut.ts`: `cut` (включая радиус контура), `seam`, `geometryPadding`; `engine/geometry/profiles.ts`: `profiles`; `engine/geometry/profiles-v4.svg`, `scripts/normalize-profiles.mjs` | `engine/geometry/cut.test.mjs` |
| Объём и внешний вид деталей | `engine/rendering/bevel.ts`: `bevel`; `engine/rendering/rotation-light.ts`: `rotationLightOpacity`; `engine/game.ts`: `paintSprite`, `drawRotation`, `repaintRotation`; `engine/rendering/colors.ts`: `boardPalette` | `engine/geometry/cut.test.mjs`, `engine/rendering/bevel.test.mjs`, `engine/rendering/rotation-light.test.mjs`, `engine/game.test.mjs` |
| Эффект наложения после опускания без сцепления | `engine/rendering/piece-shadow.ts`: `overlappingPieces`, `createPieceEffect`, `effectRaster`, `effectLayerBudget`, `OverlapEffect`; `engine/game.ts`: `finish`, `effectSprite`, `updateEffectTextureBudget`, `setOverlapEffect` | `engine/rendering/piece-shadow.test.mjs`, `engine/rendering/piece-shadow.browser.mjs`, `engine/game.test.mjs` |
| Размер рабочего пространства и размещение | `engine/board/workspace.ts`: `Group`, `imageMargins`, `createWorkspace`, `scatter`, `clamp` | `engine/board/workspace.test.mjs` |
| Сортировочные коробки | `engine/board/boxes.ts`: `SortingBox`, `drawnBox`, `boxTranslation`, `resizeBox`, `restoreBoxes`, `assignBox`; `engine/board/box-rendering.ts`: `handlesFor`, `pickBoxHandle`, `paintBox`, `paintHandle`; `engine/game.ts`: `toggleBoxMode`, `startBoxGesture`, `moveBoxGesture`, `finishBoxGesture`, `cancelBoxGesture`; `PartyState.boxes`, `Group.boxId` | `engine/board/boxes.test.mjs`, `engine/board/boxes.browser.mjs`, `engine/game.test.mjs` |
| Сцепление, угловые якоря, фиксация групп, допуск | `engine/board/assembly.ts`: `connect`, `initializeAnchors`, `isCorner`, `validSnapTolerance`, `validAngleTolerance`; `engine/game.ts`: `finish` | `engine/board/assembly.test.mjs`, `engine/game.test.mjs` |
| Свечение при соединении и локальная перерисовка | `engine/board/assembly.ts`: `connectionWave`; `engine/game.ts`: `finish`, `pieceDamage`, `renderDamage`, `paint`, `topDamage` | `engine/board/assembly.test.mjs`, `engine/game.test.mjs`, `engine/game.browser.mjs` |
| Камера, зум, панорамирование, поворот экрана | `engine/camera/camera.ts`: `resizeCamera`, `transformCamera`, `pinch`, `imageFitScale`, `workspaceFitScale`, `clampCameraToWorkspace`, `constrainResizedCamera`; `engine/game.ts`: `fit`, `zoom`, `resize`, `top.onwheel`, `top.onpointermove` | `engine/camera/camera.test.mjs`, `engine/game.test.mjs` |
| Захват детали мышью/пальцем, хитбоксы | `engine/input/hit.ts`: `pickGroup`, `pickContours`, `nearestContour`, `validTouchTolerance`, `validMouseTolerance`; `engine/game.ts`: `top.onpointerdown`, `pickPocket`, `cancelDrag` | `engine/input/hit.test.mjs`, `engine/game.test.mjs` |
| Производительность и растровое качество | `engine/rendering/raster.ts`: `rasterDimensions`, `autoRasterBudget`, `validRasterQuality`, `validRasterTarget`, `validRasterBudget`; `engine/rendering/display.ts`: `renderRatio`, `validRenderQuality`, `watchDeviceRatio`; `engine/game.ts`: `paintSprite`, `rebuildRaster`, `setRenderQuality`, `visibleSprite`, `render`, `request` | `engine/rendering/raster.test.mjs`, `engine/rendering/display.test.mjs`, `engine/game.test.mjs`, `engine/rendering/raster.browser.mjs` |
| Упрощённая отрисовка при движении камеры | `engine/rendering/overview.ts`: `overviewRaster`, `overviewMinimumPieces`; `engine/game.ts`: `scheduleOverview`, `buildOverview`, `drawOverview`, `invalidateOverview`, `requestCamera` | `engine/rendering/raster.test.mjs`, `engine/game.test.mjs` |
| Фильтр краёв, сбор одиночных деталей в карман | `engine/game.ts`: `setEdgesOnly`, `visible`, `refreshPocket`, `report`, `collectPocket`, `canPocket`; `engine/board/workspace.ts`: `createWorkspace` | `engine/board/workspace.test.mjs`, `engine/game.test.mjs` |

## Карман деталей

| Задача | Файл и якоря | Тесты |
|---|---|---|
| Положение, размер, столбцы, плотность | `engine/pocket/pocket.ts`: `resolvePocketPosition`, `effectivePocketScale`, `validPocketZoom`, `pocketMetrics`, `pocketLayout`, `maxPocketWidth`; `ui/board/game-board.tsx`: `GameBoard`, `persistPocketResize`; `app/settings/settings.ts`: `changePocketSizeAtom`; `app/App.tsx`: `effectivePocketWidth`; `engine/game.ts`: `currentPocketLayout`, `thumbnailMetrics`, `reportPocketPitch` | `engine/pocket/pocket.test.mjs`, `engine/pocket/side-pocket.browser.mjs` |
| Прокрутка, различение прокрутки и захвата, инерция | `engine/game.ts`: `changePocketZoom`, `pocketPinch`, `pocket.onpointerdown`, `pocket.onpointermove`, `pocket.onpointerup`, `pocket.onwheel`, `pocket.onkeydown`, `scrollPocket`, `paintPocket`; `engine/pocket/pocket.ts`: `pocketGestureAxes`, `clampPocketScroll`, `pocketReleaseVelocity`, `pocketFlingStep` | `engine/game.test.mjs`, `engine/pocket/pocket.test.mjs`, `engine/pocket/pocket.browser.mjs`, `engine/pocket/pocket-zoom.browser.mjs` |
| Анимация освобождения и вставки слотов | `engine/game.ts`: `refreshPocket`, `visualPocketCell`, `paintPocket`; `engine/pocket/transfer.ts`: `pocketReleaseDistance`; `engine/pocket/pocket.ts`: `reflowPocketMotion`, `pocketMotionAt` | `engine/pocket/pocket.test.mjs`, `engine/game.test.mjs` |
| Рассматривание детали мышью и касанием | `engine/game.ts`: `startInspection`, `paintInspection`, `endInspection`, `returnInspectedPiece`; `engine/pocket/transfer.ts`: `inspectionTarget`, `inspectionPose`, `inspectionDragPose` | `engine/pocket/transfer.test.mjs`, `engine/pocket/inspection.browser.mjs` |
| Бесшовное перемещение между полем и карманом | `engine/game.ts`: `transferPose`, `transferPointer`, `paintTransfer`, `releaseTransferLayer`, `moveTransfer`, `placePocketDrag`, `returnToPocket`, `droppingInPocket`; `engine/pocket/transfer.ts`: `transferScale`, `transferDistance`, `touchPocketLift`; `engine/pocket/pocket.ts`: `isPocketDrop`, `pocketInsertionIndex` | `engine/pocket/transfer.test.mjs`, `engine/game.test.mjs`, `engine/pocket/transfer.browser.mjs` |
| Мультивыбор мышью, перенос пачки | `engine/game.ts`: `pocketSelection`, `pocket.onpointerdown`, `pocket.onpointerup`, `paintTransfer`, `clampPocketBatch`, `finish` | `engine/pocket/transfer.browser.mjs` |
| Сохранение позиции и порядка | `engine/game.ts`: `getPocketAnchor`, `notifyPocketAnchor`, `refreshPocket`, `returnToPocket`; `engine/pocket/pocket.ts`: `pocketScrollForIndex`, `reflowPocketScroll`; `app/session/use-game-session.ts`: `checkpoint`, `onPocketAnchorChange`; `library/storage/library.ts`: `Party.pocketAnchor`, `Party.pocketZoom`, `PartyState.groups` | `engine/pocket/pocket.test.mjs`, `engine/game.test.mjs` |

## Экраны и сохранения

| Задача | Файл и якоря | Тесты |
|---|---|---|
| Галерея, список партий, завершённые партии | `ui/library/gallery.tsx`: `LibraryScreen`, `renderParty`, `completedImages`, `imagePriority`, `orderedImages`; `library/storage/party-summary.ts`: `latestActiveParties`, `latestActiveParty`, `partyDisplayPercent`; `ui/library/resume-party.tsx`: `ResumeParty`; `ui/library/library-card.tsx`: `LibraryCard`, `Thumb`, `ImageThumb`; `ui/library/library-navigation.ts`: `useLibraryNavigation`; `ui/library/gallery.module.css`: `.libraryGrid`, `.completedParties`, `.libraryCompletedMark`, `.libraryProgressMark` | `library/storage/party-summary.test.mjs`, `ui/library/library-navigation.test.mjs`, `ui/library/library-navigation.browser.mjs`, `ui/library/library.browser.mjs`, `ui/library/library-layout.browser.mjs` |
| Коллекции галереи, обложки, счётчик собранных, навигация | `library/images/collections.ts`: `collections`, `imageCollection`, `collectionSummaries`; `ui/library/collection-card.tsx`: `CollectionCard`; `ui/library/gallery.tsx`: `LibraryScreen`; `app/library/use-library.ts`: `collection`, `setCollection`, `upload` | `library/images/collections.test.mjs`, `ui/library/library.browser.mjs`, `ui/import/import.browser.mjs` |
| Встроенные изображения | `library/images/builtin-catalog.mjs`: `prepareBuiltinCatalog`, `writeBuiltinCatalog`; `library/images/builtin-labels.json`; `library/images/builtins.ts`: `builtins`; `library/storage/library.ts`: `openImage`; `public/images/` — оригиналы, вложенные категории и генерируемые миниатюры; `scripts/prepare-images.mjs`; `vite.config.ts`: `workbox.globPatterns` | `library/images/builtin-catalog.test.mjs`, `ui/library/library.browser.mjs`, `ui/import/import.browser.mjs` |
| Импорт файлов, папок, URL, буфера, drag-and-drop | `ui/import/add-images.tsx`: `AddImages`, `accept`, `paste`, `fromUrl`; `library/import/image-import.ts`: `clipboardImages`, `imageFromUrl`, `isImageFile`; `app/library/use-library.ts`: `upload`; `ui/library/gallery.tsx`: `LibraryScreen` | `ui/import/import.browser.mjs`, `ui/library/library.browser.mjs` |
| Сюрприз, перемешивание и скрытие оригинала | `shared/shuffle.ts`: `shuffled`, `shuffleInPlace`; `library/images/surprise.ts`: `SurpriseMode`, `paintPreview`, `mosaicCanvas`, `formatMegapixels`, `imageSurpriseMode`; `library/storage/library.ts`: `describeImage`, `nextSurpriseNumber`, `upgradeMosaicThumbnails`; `ui/library/library-card.tsx`: `Thumb`; `app/library/use-library.ts`: `surpriseImport`; `app/session/use-game-session.ts`: `Session.surprise` | `shared/shuffle.test.mjs`, `library/images/surprise.test.mjs`, `ui/library/surprise.browser.mjs` |
| Выбор сложности, цветовые уровни, пропорции, сетка превью | `ui/setup/grid.ts`: `gridsFor`, `nearestGrid`, `paintGrid`; `ui/setup/grid-picker.tsx`: `GridPicker`; `ui/shared/preview.tsx`: `Preview`; `ui/setup/setup-screen.tsx`: `SetupScreen`; `app/library/use-library.ts`: `selectImage`; `app/App.tsx`: `chosen`; `ui/setup/setup-screen.module.css`: `.setupPreview` | `ui/setup/grid.test.mjs`, `ui/setup/grid-picker.browser.mjs` |
| Старт, возобновление, выход, перезапуск | `app/App.tsx`: `App`, `home`, `restartGame`, `activeByImage`; `ui/setup/setup-screen.tsx`: `suggested`, `startNew`; `app/library/use-library.ts`: `loadSession`, `resume`; `app/session/use-game-session.ts`: `Session`, `useGameSession` (вызов `game()`) | `ui/library/library.browser.mjs`, `app/session/completion.browser.mjs` |
| Процент готовности и финальный экран | `engine/board/progress.ts`: `assemblyProgress`, `progressTarget`, `progressPercent`, `legacyProgress`, `isPartyFinished`; `app/session/use-game-session.ts`: `completionTimer`, `setResult`; `ui/dialogs/game-dialogs.tsx`: `GameDialogs`; `ui/header/game-header.tsx`: `GameHeader` | `engine/board/progress.test.mjs`, `app/session/completion.browser.mjs` |
| Время игры | `app/session/play-time.ts`: `playClock`, `formatPlayTime`; `app/session/use-game-session.ts`: `checkpoint`, `syncVisibility` | `app/session/play-time.test.mjs`, `app/session/completion.browser.mjs` |
| Сохранение, загрузка, удаление, совместимость | `library/storage/library.ts`: `GalleryImage`, `Party`, `PartyState`, `loadLibrary`, `migrateLegacy`, `saveParty`, `savePartyMetadata`, `openParty`, `deleteImage`, `deleteParty`; `app/App.tsx`: `lastSave`; `app/session/use-game-session.ts`: `checkpoint`; `app/library/use-library.ts`: `askDeleteImage`, `confirmDelete`; `ui/shared/confirm-dialog.tsx`: `ConfirmDialog` | `ui/library/library.browser.mjs`, `engine/board/progress.test.mjs` |
| Защитная рамка от системных жестов | `app/settings/edge-guard.ts`: `validEdgeGuard`, `effectiveEdgeGuard`; `app/App.tsx`: `edgeGuard`, `appWidth`, `appHeight`; `app/global.css`: `--edge-guard`, `#root`; `ui/settings/settings-dialog.tsx`: `SettingsDialog` | `app/settings/edge-guard.test.mjs`, `ui/settings/edge-guard.browser.mjs`, `engine/pocket/transfer.browser.mjs` |
| История экранов, системный возврат, продолжение последней партии | `app/navigation/navigation-history.ts`: `navigationHistory`, `routeStack`, `readRoute`; `app/App.tsx`: `onHistoryPop`, `leaveDetail`; `app/library/use-library.ts`: `cancelScreenLoad`, `resume`, `selectImage`; `ui/library/resume-party.tsx`: `ResumeParty` | `app/navigation/navigation-history.test.mjs`, `app/navigation/navigation-history.browser.mjs`, `library/storage/party-summary.test.mjs` |
| Настройки и уведомления | `app/settings/settings.ts`: `settings`, `settingAtom`, `numberSettingAtom`, `settingsWriteErrors`; `app/settings/game-settings.ts`: `readGameSettings`, `bindGameSettings`; `app/settings/settings.ts`: `changePocketSizeAtom`; `app/App.tsx`: `warn`; `ui/settings/settings-dialog.tsx`: `SettingsDialog`; `ui/settings/settings-dialog.module.css`: `.settingsDialog` (перенос подсказок, вертикальная прокрутка); `ui/shared/modal.tsx`: `Modal`; `ui/shared/icons.tsx`: `GameIcon` | `app/settings/settings.test.mjs`, `app/settings/game-settings.test.mjs`, `ui/settings/settings-layout.browser.mjs`, `engine/game.test.mjs`, `ui/library/library.browser.mjs` |
| PWA, обновление без потери партии | `vite.config.ts`: `VitePWA`; `app/pwa/update.ts`: `useAppUpdate`, `check`, `apply`, `rememberUpdateParty`, `takeUpdateParty`; `app/App.tsx`: `applyUpdate`; `app/library/use-library.ts`: `loadSession`; `engine/game.ts`: `prepareForUpdate`; `ui/update/update-notice.tsx`: `UpdateNotice`; `public/update-bridge.js` | `app/pwa/update.browser.mjs` |
| Android «Поделиться» | `vite.config.ts`: `share_target`; `public/share-target.js`: `receiveSharedImages`; `library/storage/library.ts`: `importSharedImages`; `app/library/use-library.ts`: обработка параметров `shared` и `share-error` | `ui/import/import.browser.mjs` (веб-часть) |

В таблицах пути модулей и тестов указаны относительно `src/`, если не указан иной путь.

## Вращение деталей

- `engine/board/pose.ts`: `worldPoint`, `imagePoint`, `rotateAround`, `worldRect`, `groupBounds`, `drawSprite`, `nextAngle`.
- `engine/input/double-tap.ts`: `doubleTap`, `validRotationGesture`, `rotationTapSlop`; `engine/game.ts`: `rotateOnTap`, `rotatePiece`, `visualRotation`, `spriteCenter`, `placeSpriteCenter`; `engine/board/assembly.ts`: `connect`; `engine/board/progress.ts`: `puzzleSolved`.
- `ui/setup/setup-screen.tsx`: настройка партии; `ui/shared/rotation-gesture-labels.ts`: `rotationGestureLabels` для настройки и подсказки; `library/storage/library.ts`: `Party.rotation`, `PartyState.groups`; тесты `engine/board/pose.test.mjs`, `engine/input/double-tap.test.mjs`, `engine/game.test.mjs`.

## Инварианты и точки сопряжения

- `game()` владеет изменяемыми группами и Canvas-кэшами. `report()` сообщает React состояние; `saveParty()` копирует данные перед записью. Не превращать каждый кадр анимации в React-render или запись IndexedDB.
- `Group.ids` — номера деталей; `x/y` — смещение после вращения в мировых координатах; необязательный `angle` — угол в радианах (старые сохранения: 0); `locked` — фиксация; `inPocket` — хранение одиночной детали в кармане; `boxId` — принадлежность незакреплённой группы сортировочной коробке. Коробки и принадлежность сохраняются в данных партии. Порядок групп определяет порядок в кармане. `pocketAnchor` — ID первой видимой детали, не пиксельное смещение.
- `Party.seed` и `Party.geometry` определяют воспроизводимую нарезку. Новый профиль требует новой версии геометрии; старые версии должны остаться доступными.
- Прогресс хранится в числе выполненных соединений, не размере крупнейшей группы. Завершение — достижение `progressTarget`.
- Настройки приложения — Jotai (синхронный localStorage, прежние ключи). Изображения и партии — IndexedDB (`gallery-meta:`, `gallery-data:`, `party-meta:`, `party-data:`). Миграции загрузки находятся в `loadLibrary`.
- Сюрприз не должен раскрывать оригинал раньше завершения. Скрытый режим не должен строить миниатюру по цветам изображения.

## Проверки и публикация

- `npm test` — автоматические тесты логики и симуляции Canvas/жестов.
- `npm run build` — TypeScript + Vite + service worker, результат в `dist/`.
- Браузерные тесты `src/**/*.browser.mjs` используют Playwright Core и доступный Chromium (`CHROMIUM_PATH`); `npm run test:browser` собирает приложение и запускает оба локальных сервера; отдельный сценарий принимает URL аргументом. Точный диапазон проверок — в самом тесте.
- Версия приложения — `package.json` и `package-lock.json`. GitHub Pages — `.github/workflows/pages.yml`; публикация выполняется при push в `main`.

Обновлять только затронутые строки этой карты при изменении структуры кода.
