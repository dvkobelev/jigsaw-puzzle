import { useRef, type RefObject, type CSSProperties } from "react";
import { boardPalette } from "../../engine/rendering/colors";
import type { PocketPosition } from "../../engine/pocket/pocket";
import boardStyles from "./game-board.module.css";

export function GameBoard({
  updating,
  background,
  base,
  top,
  pocket,
  pocketArea,
  dragLayer,
  pocketEnabled,
  pocketPosition,
  pocketScale,
  pocketZoom,
  pocketCount,
  sidePitch,
  maxColumns,
  effectivePocketWidth,
  effectiveColumns,
  setPocketColumns,
  setResizingPocketColumns,
}: {
  updating: boolean;
  background: string;
  base: RefObject<HTMLCanvasElement | null>;
  top: RefObject<HTMLCanvasElement | null>;
  pocket: RefObject<HTMLCanvasElement | null>;
  pocketArea: RefObject<HTMLDivElement | null>;
  dragLayer: RefObject<HTMLCanvasElement | null>;
  pocketEnabled: boolean;
  pocketPosition: PocketPosition;
  pocketScale: number;
  pocketZoom: number;
  pocketCount: number;
  sidePitch: number;
  maxColumns: number;
  effectivePocketWidth: number;
  effectiveColumns: number;
  setPocketColumns: (value: number) => void;
  setResizingPocketColumns: (value: number | undefined) => void;
}) {
  const pocketResize = useRef<{
    id: number;
    x: number;
    start: number;
    current: number;
  } | null>(null);
  function persistPocketResize() {
    if (!pocketResize.current) return;
    setPocketColumns(pocketResize.current.current);
    setResizingPocketColumns(undefined);
    pocketResize.current = null;
  }
  return (
    <main
      inert={updating}
      className={[
        boardStyles.board,
        pocketEnabled && boardStyles.withPocket,
        pocketEnabled && pocketPosition === "right" && boardStyles.pocketRight,
      ]
        .filter(Boolean)
        .join(" ")}
      style={
        {
          background: boardPalette(background).surface,
          "--pocket-width": effectivePocketWidth + "px",
          "--pocket-scale": pocketScale,
        } as CSSProperties
      }
    >
      <canvas ref={base} aria-hidden="true" />
      <canvas ref={top} aria-label="Игровое поле" />
      <div
        ref={pocketArea}
        className={boardStyles.piecePocket}
        hidden={!pocketEnabled}
        role="region"
        aria-label="Карман деталей"
      >
        {pocketEnabled && pocketPosition === "right" && (
          <div
            className={boardStyles.pocketResizer}
            role="separator"
            aria-label="Ширина кармана"
            aria-orientation="vertical"
            aria-valuemin={sidePitch}
            aria-valuemax={maxColumns * sidePitch}
            aria-valuenow={effectivePocketWidth}
            aria-valuetext={
              pocketZoom === 1
                ? `${effectiveColumns} ст.`
                : `${effectivePocketWidth} px`
            }
            tabIndex={0}
            onPointerDown={(e) => {
              if (e.button !== 0 || pocketResize.current) return;
              e.preventDefault();
              pocketResize.current = {
                id: e.pointerId,
                x: e.clientX,
                start: effectivePocketWidth,
                current: effectiveColumns,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const drag = pocketResize.current;
              if (!drag || drag.id !== e.pointerId) return;
              drag.current = Math.max(
                1,
                Math.min(
                  maxColumns,
                  Math.round((drag.start + drag.x - e.clientX) / sidePitch),
                ),
              );
              setResizingPocketColumns(drag.current);
            }}
            onPointerUp={persistPocketResize}
            onPointerCancel={persistPocketResize}
            onLostPointerCapture={persistPocketResize}
            onKeyDown={(e) => {
              const value =
                e.key === "ArrowLeft"
                  ? effectiveColumns + 1
                  : e.key === "ArrowRight"
                    ? effectiveColumns - 1
                    : e.key === "Home"
                      ? 1
                      : e.key === "End"
                        ? maxColumns
                        : undefined;
              if (value === undefined) return;
              e.preventDefault();
              const columns = Math.max(1, Math.min(maxColumns, value));
              setPocketColumns(columns);
            }}
          />
        )}
        <div
          className={boardStyles.pocketTrack}
          data-testid="pocket-track"
          style={{ background: boardPalette(background).pocket }}
        >
          <canvas
            ref={pocket}
            data-position={pocketPosition}
            tabIndex={pocketEnabled ? 0 : -1}
            title="Ctrl+колесо или два пальца — масштаб кармана. Удержание мыши — рассмотреть деталь. Ctrl+клик или долгое касание — мультивыбор."
            aria-label={`Детали в кармане: ${pocketCount}. Прокрутка стрелками или колесом.`}
          />
        </div>
      </div>
      <div className={boardStyles.dragSurface} aria-hidden="true">
        <canvas ref={dragLayer} data-testid="drag-layer" width={0} height={0} />
      </div>
    </main>
  );
}
