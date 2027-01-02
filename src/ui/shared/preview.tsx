import { useLayoutEffect, useRef } from "react";
import type { Picture } from "../../engine/game";
import { paintGrid, type Grid } from "../setup/grid";
import { deviceRatio, watchDeviceRatio } from "../../engine/rendering/display";
import { paintPreview, type SurpriseMode } from "../../library/images/surprise";
import { SurpriseAnimal } from "./surprise-animal";
import styles from "./preview.module.css";

// Match the displayed size and DPR without coupling the CSS layout to the
// canvas backing store. Each layer redraws only when its own input changes.
function watchPreviewCanvas(
  canvas: HTMLCanvasElement,
  paint: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    ratio: number,
  ) => void,
) {
  const ctx = canvas.getContext("2d")!;
  let previousWidth = 0,
    previousHeight = 0,
    previousRatio = 0;
  const draw = () => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = deviceRatio();
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (
      width === previousWidth &&
      height === previousHeight &&
      ratio === previousRatio
    )
      return;
    previousWidth = canvas.width = width;
    previousHeight = canvas.height = height;
    previousRatio = ratio;
    paint(ctx, width, height, ratio);
  };
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  const unwatchRatio = watchDeviceRatio(draw);
  return () => {
    observer.disconnect();
    unwatchRatio();
  };
}

function PictureLayer({
  image,
  surprise,
  nativeWidth,
  nativeHeight,
  framed,
  label,
}: {
  image: Picture;
  surprise: Exclude<SurpriseMode, "hidden">;
  nativeWidth: number;
  nativeHeight: number;
  framed: boolean;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const paint = (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
    ) => {
      ctx.imageSmoothingQuality = "high";
      paintPreview(ctx, image, width, height, surprise);
    };
    if (framed) return watchPreviewCanvas(canvas, paint);
    canvas.width = nativeWidth;
    canvas.height = nativeHeight;
    paint(canvas.getContext("2d")!, nativeWidth, nativeHeight);
  }, [image, surprise, nativeWidth, nativeHeight, framed]);
  return (
    <canvas
      ref={ref}
      className={framed ? styles.picture : undefined}
      data-testid="preview-picture"
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
    />
  );
}

// This transparent layer owns only piece boundaries. A future shape renderer
// can replace paintGrid here without changing the picture or spoiler modes.
function PreviewGeometry({ grid }: { grid: Grid }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { cols, rows, count } = grid;
  useLayoutEffect(() => {
    const canvas = ref.current!;
    return watchPreviewCanvas(canvas, (ctx, width, height, ratio) => {
      const color = getComputedStyle(canvas.parentElement!).backgroundColor;
      paintGrid(ctx, width, height, cols, rows, color, ratio);
    });
  }, [cols, rows]);
  return (
    <canvas
      ref={ref}
      className={styles.geometry}
      data-testid="preview-geometry"
      aria-label={`Предпросмотр сетки: ${cols} × ${rows}, ${count} деталей`}
    />
  );
}

export function Preview({
  image,
  grid,
  surprise = "none",
  surpriseNumber,
  label = "Образец изображения",
}: {
  image: Picture;
  grid?: Grid;
  surprise?: SurpriseMode;
  surpriseNumber?: number;
  label?: string;
}) {
  const scale = Math.min(1, 960 / Math.max(image.width, image.height));
  const nativeWidth = Math.max(1, Math.round(image.width * scale));
  const nativeHeight = Math.max(1, Math.round(image.height * scale));
  const framed = !!grid || surprise === "hidden";
  const picture =
    surprise === "hidden" ? (
      <div
        className={styles.hiddenPicture}
        data-testid="preview-hidden-picture"
        role={grid ? undefined : "img"}
        aria-label={grid ? undefined : label}
        aria-hidden={grid ? true : undefined}
      >
        {surpriseNumber !== undefined && (
          <SurpriseAnimal
            surpriseNumber={surpriseNumber}
            className={styles.animal}
          />
        )}
      </div>
    ) : (
      <PictureLayer
        image={image}
        surprise={surprise}
        nativeWidth={nativeWidth}
        nativeHeight={nativeHeight}
        framed={framed}
        label={grid ? undefined : label}
      />
    );
  if (!framed) return picture;
  return (
    <div
      className={styles.frame}
      style={{
        width: `min(100%, ${nativeWidth}px, calc(var(--preview-max-height, ${nativeHeight}px) * ${image.width / image.height}))`,
        aspectRatio: `${image.width} / ${image.height}`,
      }}
    >
      {picture}
      {grid && <PreviewGeometry grid={grid} />}
    </div>
  );
}
