import { useLayoutEffect, useRef } from "react";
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
  const rail = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLButtonElement[]>([]);
  const selected = Math.max(
    0,
    grids.findIndex((grid) => grid.value === value),
  );
  const active = useRef(selected);
  active.current = selected;
  const target = useRef<number | null>(null);
  function offset(index: number) {
    const viewport = rail.current;
    const button = buttons.current[index];
    if (!viewport || !button) return 0;
    const a = viewport.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    return viewport.scrollLeft + b.left + b.width / 2 - a.left - a.width / 2;
  }
  function center(index: number, smooth = false) {
    const viewport = rail.current;
    if (!viewport) return;
    const left = Math.max(
      0,
      Math.min(viewport.scrollWidth - viewport.clientWidth, offset(index)),
    );
    target.current = left;
    viewport.scrollTo({
      left,
      behavior:
        smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "smooth"
          : "instant",
    });
    if (Math.abs(viewport.scrollLeft - left) < 1) target.current = null;
  }
  function choose(index: number, focus = false) {
    index = Math.max(0, Math.min(grids.length - 1, index));
    if (!grids[index]) return;
    active.current = index;
    onChange(grids[index].value);
    if (focus) buttons.current[index]?.focus({ preventScroll: true });
    center(index, true);
  }
  function syncScroll() {
    const viewport = rail.current;
    if (!viewport || !grids.length) return;
    if (target.current !== null) {
      if (Math.abs(viewport.scrollLeft - target.current) < 1)
        target.current = null;
      else return;
    }
    let nearest = 0;
    let distance = Infinity;
    for (let i = 0; i < grids.length; i++) {
      const d = Math.abs(offset(i) - viewport.scrollLeft);
      if (d < distance) {
        nearest = i;
        distance = d;
      }
    }
    if (nearest !== active.current) {
      active.current = nearest;
      onChange(grids[nearest].value);
    }
  }
  useLayoutEffect(() => {
    center(active.current);
    const viewport = rail.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => center(active.current));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [grids]);
  return (
    <div className="grid-picker">
      <button
        className="grid-arrow"
        type="button"
        aria-label="Меньше деталей"
        disabled={selected === 0}
        onClick={() => choose(active.current - 1)}
      >
        <GameIcon name="back" />
      </button>
      <div
        ref={rail}
        className="grid-rail"
        role="radiogroup"
        aria-label="Количество деталей"
        aria-orientation="horizontal"
        onScroll={syncScroll}
        onScrollEnd={() => {
          target.current = null;
          syncScroll();
        }}
        onPointerDown={() => {
          target.current = null;
        }}
        onWheel={() => {
          target.current = null;
        }}
        onKeyDown={(e) => {
          let index: number;
          switch (e.key) {
            case "ArrowLeft":
            case "ArrowUp":
              index = active.current - 1;
              break;
            case "ArrowRight":
            case "ArrowDown":
              index = active.current + 1;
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
      <button
        className="grid-arrow grid-arrow-next"
        type="button"
        aria-label="Больше деталей"
        disabled={selected === grids.length - 1}
        onClick={() => choose(active.current + 1)}
      >
        <GameIcon name="back" />
      </button>
    </div>
  );
}
