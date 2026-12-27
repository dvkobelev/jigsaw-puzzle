import { useEffect, useLayoutEffect, useRef } from "react";
import useEmblaCarousel from "embla-carousel-react";
import type { EmblaCarouselType } from "embla-carousel";

export type LibraryTab = "gallery" | "parties";

export const libraryTabIndex = (tab: LibraryTab) => (tab === "parties" ? 1 : 0);
export const libraryTabAt = (index: number): LibraryTab =>
  index === 1 ? "parties" : "gallery";

export function useLibraryNavigation(
  tab: LibraryTab,
  setTab: (tab: LibraryTab) => void,
  busy: boolean,
) {
  const startIndex = useRef(libraryTabIndex(tab));
  const tabsRef = useRef<HTMLElement>(null);
  const latest = useRef({ busy, tab, setTab });
  latest.current = { busy, tab, setTab };
  // Use the existing carousel's touch handling. Mouse clicks and vertical
  // scrolling remain native, including in long, independently scrolling lists.
  const watchDrag = useRef(
    (_api: EmblaCarouselType, event: MouseEvent | TouchEvent) =>
      event.type === "touchstart" &&
      (event as TouchEvent).touches.length === 1 &&
      !latest.current.busy &&
      !document.querySelector('[role="dialog"]'),
  );
  const [viewportRef, api] = useEmblaCarousel({
    startIndex: startIndex.current,
    align: "start",
    watchDrag: watchDrag.current,
    watchFocus: false,
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });
  useEffect(() => {
    if (!api) return;
    const carousel = api;
    function updateProgress() {
      const progress = Math.max(0, Math.min(1, carousel.scrollProgress()));
      tabsRef.current?.style.setProperty(
        "--library-progress",
        String(progress),
      );
    }
    function select() {
      const next = libraryTabAt(carousel.selectedScrollSnap());
      if (next !== latest.current.tab) latest.current.setTab(next);
      updateProgress();
    }
    function reInit() {
      carousel.scrollTo(libraryTabIndex(latest.current.tab), true);
      updateProgress();
    }
    function pointerUp() {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches)
        carousel.scrollTo(carousel.selectedScrollSnap(), true);
    }
    carousel
      .on("scroll", updateProgress)
      .on("select", select)
      .on("reInit", reInit)
      .on("pointerUp", pointerUp);
    updateProgress();
    return () => {
      carousel
        .off("scroll", updateProgress)
        .off("select", select)
        .off("reInit", reInit)
        .off("pointerUp", pointerUp);
    };
  }, [api]);
  useLayoutEffect(() => {
    const index = libraryTabIndex(tab);
    if (!api) {
      tabsRef.current?.style.setProperty("--library-progress", String(index));
      return;
    }
    if (api.selectedScrollSnap() !== index) {
      api.scrollTo(
        index,
        busy || matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    }
  }, [api, busy, tab]);
  return { viewportRef, tabsRef };
}
