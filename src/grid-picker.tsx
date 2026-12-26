import { useEffect, useRef } from "react";
import useEmblaCarousel from "embla-carousel-react";
import type { Grid } from "./grid";
import { GameIcon } from "./icons";

export function GridPicker({
  grids,
  value,
  onChange,
}: {
  grids: Grid[];
  value: string;
  onChange: (value: string) => void;
}) {
  const selected = Math.max(
    0,
    grids.findIndex((grid) => grid.value === value),
  );
  const buttons = useRef<HTMLButtonElement[]>([]);
  // Keep the initial index stable; Embla handles drag, momentum and resizing.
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
    const sync = () => {
      const grid = grids[api.selectedScrollSnap()];
      if (grid) onChange(grid.value);
    };
    api.on("select", sync);
    return () => {
      api.off("select", sync);
    };
  }, [api, grids, onChange]);

  useEffect(() => {
    if (api && api.selectedScrollSnap() !== selected)
      api.scrollTo(selected, true);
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
    <div className="grid-picker">
      <button
        className="grid-arrow"
        type="button"
        aria-label="Меньше деталей"
        disabled={selected === 0}
        onClick={() => choose(selected - 1)}
      >
        <GameIcon name="back" />
      </button>
      <div
        ref={rail}
        className="grid-rail"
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
        <div className="grid-slides">
          {grids.map((grid, index) => (
            <button
              key={grid.value}
              ref={(element) => {
                if (element) buttons.current[index] = element;
              }}
              type="button"
              className="grid-option"
              role="radio"
              aria-checked={index === selected}
              aria-label={`${grid.count} деталей, ${grid.cols} × ${grid.rows}`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => choose(index)}
            >
              <strong>{grid.count}</strong>
              <small>
                {grid.cols} × {grid.rows}
              </small>
            </button>
          ))}
        </div>
      </div>
      <button
        className="grid-arrow grid-arrow-next"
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
