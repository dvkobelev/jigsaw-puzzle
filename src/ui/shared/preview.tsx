import { useEffect, useRef } from "react";
import type { Picture } from "../../engine/game";
import { paintGridRelief, type Grid } from "../setup/grid";
import { paintPreview, type SurpriseMode } from "../../library/images/surprise";

export function Preview({
  image,
  grid,
  surprise = "none",
  label = "Образец изображения",
}: {
  image: Picture;
  grid?: Grid;
  surprise?: SurpriseMode;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = grid?.cols,
    rows = grid?.rows;
  useEffect(() => {
    const c = ref.current!;
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    const ctx = c.getContext("2d")!;
    paintPreview(ctx, image, c.width, c.height, surprise);
    if (cols && rows) paintGridRelief(ctx, c.width, c.height, cols, rows);
  }, [image, cols, rows, surprise]);
  return (
    <canvas
      ref={ref}
      aria-label={
        grid
          ? `Предпросмотр сетки: ${grid.cols} × ${grid.rows}, ${grid.count} деталей`
          : label
      }
    />
  );
}
