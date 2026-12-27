// Measure foreground play in monotonic time, independently of wall-clock changes.
export function playClock(initialMs = 0, now = () => performance.now()) {
  let elapsed = Math.max(0, Number.isFinite(initialMs) ? initialMs : 0);
  let started: number | undefined;
  const read = () =>
    Math.floor(
      elapsed + (started === undefined ? 0 : Math.max(0, now() - started)),
    );
  return {
    read,
    resume() {
      started ??= now();
    },
    pause() {
      elapsed = read();
      started = undefined;
    },
  };
}

export function formatPlayTime(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = seconds % 60;
  return [
    hours ? hours + " ч" : "",
    minutes || hours ? minutes + " мин" : "",
    remainder + " с",
  ]
    .filter(Boolean)
    .join(" ");
}
