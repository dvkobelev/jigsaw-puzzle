import { useLayoutEffect, useRef } from "react";
import type { Picture } from "../../engine/game";
import { paintGrid, type Grid } from "../setup/grid";
import { deviceRatio, watchDeviceRatio } from "../../engine/rendering/display";
import { paintPreview, type SurpriseMode } from "../../library/images/surprise";
import { SurpriseAnimal } from "./surprise-animal";
import styles from "./preview.module.css";

export function Preview({
  image,
  grid,
  surprise = "none",
  hiddenImageId,
  label = "Образец изображения",
}: {
  image: Picture;
  grid?: Grid;
  surprise?: SurpriseMode;
  hiddenImageId?: string;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = grid?.cols,
    rows = grid?.rows;
  const scale = Math.min(1, 960 / Math.max(image.width, image.height));
  const nativeWidth = Math.max(1, Math.round(image.width * scale));
  const nativeHeight = Math.max(1, Math.round(image.height * scale));
  useLayoutEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    if (!cols || !rows) {
      c.width = nativeWidth;
      c.height = nativeHeight;
      paintPreview(ctx, image, c.width, c.height, surprise);
      return;
    }
    let previousWidth = 0,
      previousHeight = 0;
    const draw = () => {
      const rect = c.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratio = deviceRatio();
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (width === previousWidth && height === previousHeight) return;
      previousWidth = c.width = width;
      previousHeight = c.height = height;
      ctx.imageSmoothingQuality = "high";
      paintPreview(ctx, image, width, height, surprise);
      const color = getComputedStyle(c.parentElement!).backgroundColor;
      paintGrid(ctx, width, height, cols, rows, color, ratio);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(c);
    const unwatchRatio = watchDeviceRatio(draw);
    return () => {
      observer.disconnect();
      unwatchRatio();
    };
  }, [image, cols, rows, surprise, nativeWidth, nativeHeight]);
  const overlay = surprise === "hidden" && hiddenImageId !== undefined;
  const gridStyle =
    grid || overlay
      ? {
          // Keep CSS dimensions independent of the DPR-sized backing buffer.
          width: `min(100%, ${nativeWidth}px, calc(var(--preview-max-height) * ${image.width / image.height}))`,
          aspectRatio: `${image.width} / ${image.height}`,
        }
      : undefined;
  const canvas = (
    <canvas
      ref={ref}
      style={
        overlay
          ? { width: "100%", aspectRatio: `${image.width} / ${image.height}` }
          : gridStyle
      }
      aria-label={
        grid
          ? `Предпросмотр сетки: ${grid.cols} × ${grid.rows}, ${grid.count} деталей`
          : label
      }
    />
  );
  return overlay ? (
    <div className={styles.hiddenPreview} style={gridStyle}>
      {canvas}
      <SurpriseAnimal imageId={hiddenImageId} className={styles.animal} />
    </div>
  ) : (
    canvas
  );
}
