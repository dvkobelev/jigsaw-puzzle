declare module "headbreaker/src/manufacturer" {
  interface Edge {
    isNone(): boolean;
    isTab(): boolean;
  }
  export default class Manufacturer {
    withInsertsGenerator(fn: (n: number) => unknown): void;
    withDimensions(x: number, y: number): void;
    build(): { pieces: Record<"up" | "right" | "down" | "left", Edge>[] };
  }
}
declare module "headbreaker/src/sequence" {
  export function flipflop(n: number): unknown;
}
