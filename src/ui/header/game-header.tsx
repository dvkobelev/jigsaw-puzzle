import type { RefObject } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { version } from "../../../package.json";
import { GameIcon } from "../shared/icons";
import type { LibraryTab } from "../library/library-navigation";
import headerStyles from "./game-header.module.css";

export function GameHeader({
  edgeGuard,
  updating,
  busy,
  session,
  picture,
  tab,
  home,
  menuTrigger,
  openingModal,
  openMenuModal,
  updateAvailable,
  onUpdate,
  progress,
  target,
  percentage,
  edgesOnly,
  frameComplete,
  pocketEnabled,
  pocketCount,
  freeCount,
  boxMode,
  onBox,
  previewTrigger,
  onFit,
  onEdges,
  onCollect,
  onPreview,
}: {
  edgeGuard: number;
  updating: boolean;
  busy: boolean;
  session?: { surprise?: boolean };
  picture: boolean;
  tab: LibraryTab;
  home: (tab: LibraryTab) => void;
  menuTrigger: RefObject<HTMLButtonElement | null>;
  openingModal: RefObject<boolean>;
  openMenuModal: (value: "settings" | "restart" | "update") => void;
  updateAvailable: boolean;
  onUpdate: () => void;
  progress: number;
  target: number;
  percentage: number;
  edgesOnly: boolean;
  frameComplete: boolean;
  pocketEnabled: boolean;
  pocketCount: number;
  freeCount: number;
  boxMode: boolean;
  onBox: () => void;
  previewTrigger: RefObject<HTMLButtonElement | null>;
  onFit: () => void;
  onEdges: () => void;
  onCollect: () => void;
  onPreview: () => void;
}) {
  const inGallery = !session && !picture && tab === "gallery";
  const identity = (
    <>
      <span className={headerStyles.brandName}>Пазлы</span>
      <small className={headerStyles.version}>v{version}</small>
    </>
  );
  return (
    <header
      inert={updating}
      className={
        headerStyles.gameHeader +
        (!session ? " " + headerStyles.homeHeader : "")
      }
    >
      <Menu.Root>
        <Menu.Trigger asChild>
          <button
            ref={menuTrigger}
            type="button"
            className={headerStyles.toolbarButton}
            aria-label="Меню игры"
            title="Меню игры"
            disabled={busy}
          >
            <GameIcon name="menu" />
          </button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            className={headerStyles.gameMenuPanel}
            align="start"
            sideOffset={10}
            collisionPadding={edgeGuard + 8}
            onCloseAutoFocus={(event) => {
              if (openingModal.current) {
                event.preventDefault();
                openingModal.current = false;
              }
            }}
          >
            <Menu.Label className={headerStyles.menuApp}>
              <img src="./icon.svg" width="28" alt="" />
              <span>
                Пазлы <small>v{version}</small>
              </span>
            </Menu.Label>
            <Menu.Item disabled={inGallery} onSelect={() => home("gallery")}>
              <GameIcon name="new" /> Галерея
            </Menu.Item>
            <Menu.Item
              disabled={!session && !picture && tab === "parties"}
              onSelect={() => home("parties")}
            >
              <GameIcon name="edges" /> Мои партии
            </Menu.Item>
            {session && (
              <>
                <Menu.Item onSelect={() => openMenuModal("restart")}>
                  <GameIcon name="restart" /> Начать заново
                </Menu.Item>
                <Menu.Item onSelect={onFit}>
                  <GameIcon name="fit" /> Вместить поле
                </Menu.Item>
              </>
            )}
            <Menu.Separator className={headerStyles.menuDivider} />
            <Menu.Item onSelect={() => openMenuModal("settings")}>
              <GameIcon name="settings" /> Настройки
            </Menu.Item>
            <Menu.Item onSelect={onUpdate}>
              <GameIcon name="restart" />{" "}
              {updateAvailable ? "Обновить игру" : "Проверить обновления"}
            </Menu.Item>
            {session && (
              <>
                <Menu.Separator className={headerStyles.menuDivider} />
                <Menu.Label className={headerStyles.menuStatus}>
                  {progress >= target ? "Пазл собран!" : "Прогресс сборки"}
                  <strong>
                    {progress} из {target} соединений ·{" "}
                    {new Intl.NumberFormat("ru-RU", {
                      maximumFractionDigits: 1,
                    }).format(percentage)}
                    %
                  </strong>
                </Menu.Label>
              </>
            )}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {inGallery ? (
        <div className={headerStyles.gameIdentity}>{identity}</div>
      ) : (
        <button
          type="button"
          className={`${headerStyles.gameIdentity} ${headerStyles.homeButton}`}
          aria-label="Пазлы — в галерею"
          title="В галерею"
          disabled={busy}
          onClick={() => home("gallery")}
        >
          {identity}
        </button>
      )}
      {session && (
        <>
          <div
            className={headerStyles.progressTrack}
            data-testid="progress-track"
            role="progressbar"
            aria-label="Прогресс сборки"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={target}
          >
            <span style={{ width: percentage + "%" }} />
          </div>
          <div
            className={headerStyles.gameActions}
            role="group"
            aria-label="Игровые действия"
          >
            <button
              type="button"
              className={headerStyles.toolbarButton}
              aria-pressed={edgesOnly}
              disabled={frameComplete}
              aria-label="Края"
              title={
                frameComplete
                  ? "Рамка собрана"
                  : pocketEnabled
                    ? "Показать только крайние детали в кармане"
                    : "Показать только крайние детали"
              }
              onClick={onEdges}
            >
              <GameIcon name="edges" />
            </button>
            <button
              type="button"
              className={headerStyles.toolbarButton}
              aria-pressed={boxMode}
              aria-label="Добавить коробку"
              title={
                boxMode
                  ? "Коснитесь поля или выделите область"
                  : "Добавить коробку для сортировки"
              }
              disabled={progress >= target}
              onClick={onBox}
            >
              <GameIcon name="box" />
            </button>
            {pocketEnabled && (
              <button
                type="button"
                className={headerStyles.toolbarButton}
                aria-label="Убрать одиночные детали в карман"
                title={`Убрать одиночные детали в карман (в кармане: ${pocketCount})`}
                disabled={!freeCount}
                onClick={onCollect}
              >
                <GameIcon name="pocket" />
              </button>
            )}
            <button
              type="button"
              className={headerStyles.toolbarButton}
              aria-label="Образец"
              title={
                session.surprise
                  ? "Изображение скрыто до сборки"
                  : "Образец изображения"
              }
              disabled={session.surprise}
              ref={previewTrigger}
              onClick={onPreview}
            >
              <GameIcon name={session.surprise ? "previewHidden" : "preview"} />
            </button>
          </div>
        </>
      )}
    </header>
  );
}
