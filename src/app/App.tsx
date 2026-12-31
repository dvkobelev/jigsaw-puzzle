import { useLibrary } from "./library/use-library";
import { useGameSession, type Session } from "./session/use-game-session";
import { GameHeader } from "../ui/header/game-header";
import { GameBoard } from "../ui/board/game-board";
import { SetupScreen } from "../ui/setup/setup-screen";
import { SettingsDialog } from "../ui/settings/settings-dialog";
import { UpdateNotice } from "../ui/update/update-notice";
import { GameDialogs, type GameModal } from "../ui/dialogs/game-dialogs";
import toastStyles from "./App.module.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { settings, settingsWriteErrors } from "./settings/settings";
import { effectiveEdgeGuard } from "./settings/edge-guard";
import { gridsFor, nearestGrid } from "../ui/setup/grid";
import {
  resolvePocketPosition,
  maxPocketWidth,
  effectivePocketScale,
} from "../engine/pocket/pocket";
import { LibraryScreen, type LibraryTab } from "../ui/library/gallery";
import { latestActiveParties } from "../library/storage/party-summary";
import { newId } from "../library/storage/library";
import { useAppUpdate, rememberUpdateParty } from "./pwa/update";
import {
  isSettingsEntry,
  settingsHistory,
} from "./navigation/settings-history";
import {
  progressTarget,
  progressPercent,
  progressVersion,
} from "../engine/board/progress";

export function App() {
  const background = useAtomValue(settings.background);
  const configuredGuard = useAtomValue(settings.edgeGuard);
  const pocketEnabled = useAtomValue(settings.pocketEnabled);
  const pocketMode = useAtomValue(settings.pocketMode);
  const pocketSize = useAtomValue(settings.pocketSize);
  const legacyPocketWidth = useAtomValue(settings.legacyPocketWidth);
  const [savedPocketColumns, setPocketColumns] = useAtom(
    settings.pocketColumns,
  );
  const settingsErrorCount = useAtomValue(settingsWriteErrors);
  const [resizingPocketColumns, setResizingPocketColumns] = useState<number>();
  const pocketColumns = resizingPocketColumns ?? savedPocketColumns;
  const [session, play] = useState<Session>();
  const [grid, select] = useState("6×4");
  const [windowSize, setWindowSize] = useState(() => ({
    width: innerWidth,
    height: innerHeight,
  }));
  const [modal, setModal] = useState<GameModal>(() =>
    isSettingsEntry(history.state) ? "settings" : null,
  );
  const settingsNavigation = useMemo(
    () =>
      settingsHistory(history, (open) =>
        setModal((current) =>
          open ? "settings" : current === "settings" ? null : current,
        ),
      ),
    [],
  );
  useEffect(() => {
    const onPop = (event: PopStateEvent) => settingsNavigation.pop(event.state);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [settingsNavigation]);
  // A completion or another screen may replace the settings dialog.
  // Remove its history entry without closing the replacement dialog.
  useEffect(() => {
    if (modal !== "settings" && isSettingsEntry(history.state))
      settingsNavigation.close();
  }, [modal, settingsNavigation]);
  const [error, setError] = useState<{ message: string } | null>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const openingModal = useRef(false);
  const lastSave = useRef<Promise<boolean>>(Promise.resolve(true));

  const {
    images,
    parties,
    setParties,
    picture,
    tab,
    setTab,
    collection,
    setCollection,
    busy,
    surpriseImport,
    setSurpriseImport,
    deleteTarget,
    setDeleteTarget,
    closePicture,
    clearPicture,
    upload,
    selectImage,
    resume,
    askDeleteImage,
    confirmDelete,
  } = useLibrary({ play, lastSave, warn });
  const {
    board,
    base,
    top,
    pocket,
    pocketArea,
    dragLayer,
    sidePitch,
    pocketZoom,
    rasterInfo,
    result,
    setResult,
    pocketCount,
    freeCount,
    boxMode,
    progress,
    edgesOnly,
    frameComplete,
  } = useGameSession({
    session,
    setParties,
    lastSave,
    warn,
    onComplete: () => setModal("complete"),
  });
  const edgeGuard = effectiveEdgeGuard(
    configuredGuard,
    windowSize.width,
    windowSize.height,
  );
  const appWidth = windowSize.width - 2 * edgeGuard;
  const appHeight = windowSize.height - 2 * edgeGuard;
  useLayoutEffect(() => {
    const style = document.documentElement.style;
    style.setProperty("--edge-guard", `${edgeGuard}px`);
    return () => {
      style.removeProperty("--edge-guard");
    };
  }, [edgeGuard]);
  const pocketPosition = resolvePocketPosition(pocketMode, appWidth, appHeight);
  function warn(message: string) {
    // A repeated warning gets its own lifetime, even if the text is unchanged.
    setError(message ? { message } : null);
  }
  useEffect(() => {
    if (settingsErrorCount) warn("Не удалось сохранить настройки.");
  }, [settingsErrorCount]);
  useEffect(() => {
    if (!error) return;
    const timeout = setTimeout(() => {
      setError((current) => (current === error ? null : current));
    }, 5000);
    return () => clearTimeout(timeout);
  }, [error]);
  const updater = useAppUpdate();
  const [hideUpdateNotice, setHideUpdateNotice] = useState(false);
  const [preparingUpdate, setPreparingUpdate] = useState(false);
  const updateLock = useRef(false);
  const updating = preparingUpdate || updater.applying;

  async function applyUpdate() {
    if (busy || updater.applying || updateLock.current) return;
    updateLock.current = true;
    setHideUpdateNotice(false);
    setPreparingUpdate(true);
    try {
      board.current?.prepareForUpdate();
      if (!(await lastSave.current)) {
        warn("Не удалось сохранить партию. Обновление отложено.");
        return;
      }
      await updater.apply(() => rememberUpdateParty(session?.id));
    } finally {
      updateLock.current = false;
      setPreparingUpdate(false);
    }
  }
  const maxColumns = Math.max(
    1,
    Math.floor(maxPocketWidth(appWidth) / sidePitch),
  );
  const effectiveColumns = Math.min(
    maxColumns,
    pocketColumns || Math.max(1, Math.floor(legacyPocketWidth / sidePitch)),
  );
  const effectivePocketWidth = effectiveColumns * sidePitch;
  useEffect(() => {
    if (!updater.available) setHideUpdateNotice(false);
  }, [updater.available]);
  useEffect(() => {
    const resize = () =>
      setWindowSize({ width: innerWidth, height: innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function openMenuModal(value: "settings" | "restart" | "update") {
    openingModal.current = true;
    if (value === "settings") settingsNavigation.open();
    else setModal(value);
  }
  const activeByImage = useMemo(() => latestActiveParties(parties), [parties]);
  const grids = useMemo(
    () => (picture ? gridsFor(picture.image.width, picture.image.height) : []),
    [picture],
  );
  const chosen =
    grids.find((g) => g.value === grid) ??
    (grids.length
      ? nearestGrid(
          grids,
          grid
            .split("×")
            .map(Number)
            .reduce((a, b) => a * b),
        )
      : undefined);
  function home(next: LibraryTab) {
    setModal(null);
    setResult(undefined);
    warn("");
    closePicture();
    play(undefined);
    setTab(next);
  }
  function restartGame() {
    if (!session) return;
    setModal(null);
    setResult(undefined);
    warn("");
    play({
      ...session,
      groups: undefined,
      boxes: undefined,
      edgesOnly: false,
      pocketAnchor: undefined,
      pocketZoom,
      progress: 0,
      elapsedMs: 0,
      timePartial: false,
    });
  }
  const cols = chosen?.cols ?? 1,
    rows = chosen?.rows ?? 1;
  const total = session ? session.cols * session.rows : 0;
  const target = progressTarget(total);
  const percentage = progressPercent(progress, total);
  return (
    <>
      <GameHeader
        edgeGuard={edgeGuard}
        updating={updating}
        busy={busy}
        session={session}
        picture={!!picture}
        tab={tab}
        home={home}
        menuTrigger={menuTrigger}
        openingModal={openingModal}
        openMenuModal={openMenuModal}
        updateAvailable={updater.available}
        onUpdate={() => {
          if (updater.available) void applyUpdate();
          else {
            openMenuModal("update");
            void updater.check();
          }
        }}
        progress={progress}
        target={target}
        percentage={percentage}
        edgesOnly={edgesOnly}
        frameComplete={frameComplete}
        pocketEnabled={pocketEnabled}
        pocketCount={pocketCount}
        freeCount={freeCount}
        boxMode={boxMode}
        onBox={() => board.current?.toggleBoxMode()}
        previewTrigger={previewTrigger}
        onFit={() => board.current?.fit()}
        onEdges={() => board.current?.setEdgesOnly(!edgesOnly)}
        onCollect={() => board.current?.collectPocket()}
        onPreview={() => setModal("preview")}
      />
      {updater.available && !hideUpdateNotice && !modal && !busy && (
        <UpdateNotice
          updating={updating}
          message={updater.message}
          onUpdate={() => void applyUpdate()}
          onDismiss={() => setHideUpdateNotice(true)}
        />
      )}
      {session && (
        <GameBoard
          updating={updating}
          background={background}
          base={base}
          top={top}
          pocket={pocket}
          pocketArea={pocketArea}
          dragLayer={dragLayer}
          pocketEnabled={pocketEnabled}
          pocketPosition={pocketPosition}
          pocketScale={effectivePocketScale(
            pocketSize,
            session.cols * session.rows,
            pocketZoom,
          )}
          pocketZoom={pocketZoom}
          pocketCount={pocketCount}
          sidePitch={sidePitch}
          maxColumns={maxColumns}
          effectivePocketWidth={effectivePocketWidth}
          effectiveColumns={effectiveColumns}
          setPocketColumns={setPocketColumns}
          setResizingPocketColumns={setResizingPocketColumns}
        />
      )}
      {!session && !picture && (
        <LibraryScreen
          images={images}
          parties={parties}
          activeByImage={activeByImage}
          tab={tab}
          setTab={setTab}
          collection={collection}
          setCollection={setCollection}
          busy={busy || updating}
          surprise={surpriseImport}
          onSurpriseChange={setSurpriseImport}
          onImport={upload}
          onImage={selectImage}
          onParty={resume}
          onDeleteImage={askDeleteImage}
          onDeleteParty={(item) => setDeleteTarget({ type: "party", item })}
        />
      )}
      {!session && picture && (
        <SetupScreen
          updating={updating}
          busy={busy}
          picture={picture}
          resumeParty={activeByImage.get(picture.item.id)}
          onResume={resume}
          chosen={chosen}
          grids={grids}
          closePicture={closePicture}
          select={select}
          onStart={(rotation) => {
            if (!chosen) return;
            select(chosen.value);
            play({
              id: newId(),
              imageId: picture.item.id,
              image: picture.image,
              surprise: picture.item.surpriseNumber !== undefined,
              cols,
              rows,
              seed: Math.floor(Math.random() * 2 ** 32),
              geometry: 4,
              rotation,
              progress: 0,
              progressVersion,
              elapsedMs: 0,
              updatedAt: Date.now(),
            });
            clearPicture();
          }}
        />
      )}
      <GameDialogs
        deleteTarget={deleteTarget}
        busy={busy}
        onCancelDelete={() => setDeleteTarget(null)}
        confirmDelete={confirmDelete}
        menuTrigger={menuTrigger}
        session={session}
        result={result}
        modal={modal}
        onClose={() => setModal(null)}
        previewTrigger={previewTrigger}
        onChooseAnother={() => home("gallery")}
        restartGame={restartGame}
        updater={updater}
        updating={updating}
        applyUpdate={applyUpdate}
      />
      <SettingsDialog
        open={modal === "settings"}
        onClose={settingsNavigation.close}
        menuTrigger={menuTrigger}
        activeGame={!!session}
        effectiveGuard={edgeGuard}
        rasterInfo={rasterInfo}
        sidePitch={sidePitch}
      />
      {error && (
        <aside
          className={toastStyles.toast}
          role="alert"
          onClick={() => warn("")}
        >
          {error.message}
        </aside>
      )}
    </>
  );
}
