import pickerStyles from "./grid-picker.module.css";
import { useEffect, useRef } from "react";
import useEmblaCarousel from "embla-carousel-react";
import type { GridOption } from "./grid";
import { GameIcon } from "../shared/icons";

export function GridPicker({
  grids,
  value,
  onChange,
}: {
  grids: GridOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const selected = Math.max(
    0,
    grids.findIndex((grid) => grid.value === value),
  );
  const buttons = useRef<HTMLButtonElement[]>([]);
  const dragging = useRef(false);
  const lastVisible = useRef(selected);
  // Keep the initial index stable; Embla handles dragging and snapping.
  const startIndex = useRef(selected);
  const [rail, api] = useEmblaCarousel({
    align: "center",
    containScroll: false,
    startIndex: startIndex.current,
    watchFocus: false,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });

  useEffect(() => {
    if (!api) return;
    const selectIndex = (index: number) => {
      const grid = grids[index];
      if (grid) {
        lastVisible.current = index;
        onChange(grid.value);
      }
    };
    // Read the rendered position, not Embla's predicted momentum target.
    const nearest = () => {
      const progress = api.scrollProgress();
      return api
        .scrollSnapList()
        .reduce(
          (best, snap, index, snaps) =>
            Math.abs(snap - progress) < Math.abs(snaps[best] - progress)
              ? index
              : best,
          0,
        );
    };
    const sync = () => {
      if (!dragging.current) selectIndex(api.selectedScrollSnap());
    };
    const followCenter = () => {
      if (!dragging.current) return;
      const index = nearest();
      if (index !== lastVisible.current) selectIndex(index);
    };
    const startDrag = () => {
      dragging.current = true;
      followCenter();
    };
    const endDrag = () => {
      if (!dragging.current) return;
      const index = nearest();
      dragging.current = false;
      selectIndex(index);
      // Override the release momentum: the visible centered option wins.
      api.scrollTo(
        index,
        matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    };
    const reInit = () => {
      dragging.current = false;
      api.scrollTo(lastVisible.current, true);
    };
    api.on("select", sync);
    api.on("pointerDown", startDrag);
    api.on("scroll", followCenter);
    api.on("pointerUp", endDrag);
    api.on("reInit", reInit);
    return () => {
      api.off("select", sync);
      api.off("pointerDown", startDrag);
      api.off("scroll", followCenter);
      api.off("pointerUp", endDrag);
      api.off("reInit", reInit);
    };
  }, [api, grids, onChange]);

  useEffect(() => {
    if (!dragging.current) {
      lastVisible.current = selected;
      if (api && api.selectedScrollSnap() !== selected)
        api.scrollTo(selected, true);
    }
  }, [api, selected]);

  function choose(index: number, focus = false) {
    index = Math.max(0, Math.min(grids.length - 1, index));
    if (!grids[index]) return;
    if (focus) buttons.current[index]?.focus({ preventScroll: true });
    onChange(grids[index].value);
    api?.scrollTo(
      index,
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }

  return (
    <div className={pickerStyles.gridPicker}>
      <button
        className={pickerStyles.gridArrow}
        type="button"
        aria-label="Меньше деталей"
        disabled={selected === 0}
        onClick={() => choose(selected - 1)}
      >
        <GameIcon name="back" />
      </button>
      <div
        ref={rail}
        className={pickerStyles.gridRail}
        data-testid="grid-rail"
        role="radiogroup"
        aria-label="Количество деталей"
        aria-orientation="horizontal"
        onKeyDown={(e) => {
          let index: number;
          switch (e.key) {
            case "ArrowLeft":
            case "ArrowUp":
              index = selected - 1;
              break;
            case "ArrowRight":
            case "ArrowDown":
              index = selected + 1;
              break;
            case "Home":
              index = 0;
              break;
            case "End":
              index = grids.length - 1;
              break;
            default:
              return;
          }
          e.preventDefault();
          choose(index, true);
        }}
      >
        <div className={pickerStyles.gridSlides}>
          {grids.map((grid, index) => (
            <button
              key={grid.value}
              ref={(element) => {
                if (element) buttons.current[index] = element;
              }}
              type="button"
              className={pickerStyles.gridOption}
              data-difficulty={grid.target}
              role="radio"
              aria-checked={index === selected}
              aria-label={`${grid.count} деталей, ${grid.cols} × ${grid.rows}`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => choose(index)}
            >
              <span
                className={pickerStyles.gridBubble}
                data-testid="grid-bubble"
              >
                <strong>{grid.count}</strong>
                <small>
                  {grid.cols} × {grid.rows}
                </small>
              </span>
            </button>
          ))}
        </div>
      </div>
      <button
        className={[pickerStyles.gridArrow, pickerStyles.gridArrowNext].join(
          " ",
        )}
        type="button"
        aria-label="Больше деталей"
        disabled={selected === grids.length - 1}
        onClick={() => choose(selected + 1)}
      >
        <GameIcon name="back" />
      </button>
    </div>
  );
}
