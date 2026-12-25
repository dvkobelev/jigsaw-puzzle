import svg from "./assets/profiles-v4.svg?raw";

type Point = [number, number];

// The canonical SVG contains one M and a chain of C segments per named path.
// Read it once; no SVG nodes, network requests or parsing in the render loop.
export const profiles = ["narrow", "medium", "wide"].map((id): Point[] => {
  const d = svg.match(new RegExp(`<path id="${id}" d="([^"]+)"`))?.[1];
  if (!d || !/^M[-\d. ]+C[-\d. ]+$/.test(d))
    throw new Error(`Invalid canonical profile: ${id}`);
  const numbers = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  if (numbers.length < 8 || (numbers.length - 2) % 6)
    throw new Error(`Invalid Bézier coordinates: ${id}`);
  const points: Point[] = [];
  for (let i = 0; i < numbers.length; i += 2)
    points.push([
      (numbers[i] - numbers[0]) / 1000,
      (numbers[1] - numbers[i + 1]) / 1000,
    ]);
  return points;
});
