export const defaultBackground = "#eceeeb";
export function validBackground(value: unknown): value is string {
  return typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value);
}
export function boardPalette(color: string) {
  function shade(amount: number, darken = false) {
    const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    // Blend toward black or white to retain a visible boundary on dark colors.
    const light = (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722) / 255;
    const target = darken || light > 0.27 ? 0 : 255;
    return (
      "#" +
      rgb
        .map((v) =>
          Math.round(v + (target - v) * amount)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  return {
    surface: color,
    field: shade(0.1),
    pocket: shade(0.15, true),
  };
}
