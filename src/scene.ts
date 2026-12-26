// Fixed seed keeps the sample identical after restoring a game.
export function landscape(pixelScale = 4) {
  const c = document.createElement("canvas");
  c.width = Math.round(1024 * pixelScale);
  c.height = Math.round(768 * pixelScale);
  const g = c.getContext("2d")!;
  g.scale(pixelScale, pixelScale);
  let seed = 17;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function gradient(y: number, h: number, ...colors: string[]) {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => grad.addColorStop(i / (colors.length - 1), v));
    g.fillStyle = grad;
    g.fillRect(0, y, 1024, h);
  }
  gradient(0, 500, "#5188a5", "#f5b690", "#ffda92");
  g.fillStyle = "#ffefb2";
  g.beginPath();
  g.arc(642, 264, 83, 0, Math.PI * 2);
  g.fill();
  function ridge(y: number, a: number, color: string, trees = false) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 768);
    let drift = 0;
    for (let x = 0; x <= 1024; x += 2) {
      drift = drift * 0.95 + random() * 6 - 3;
      const top =
        y +
        a *
          (Math.sin(x / 110 + y) +
            0.32 * Math.sin(x / 43 + y) +
            0.13 * Math.cos(x / 23)) +
        drift;
      g.lineTo(x, top);
      if (trees) g.lineTo(x + 1, top - random() * 15);
    }
    g.lineTo(1024, 768);
    g.fill();
  }
  ridge(353, 65, "#bf7970");
  ridge(409, 46, "#825970");
  ridge(457, 32, "#364c62", true);
  gradient(490, 278, "#ffcb89", "#6e999e", "#335d70");
  for (let i = 0; i < 1300; i++) {
    const y = random() * 278,
      x = random() * 1024;
    g.fillStyle =
      Math.abs(x - 641) < random() * (y * 0.5 + 25) ? "#ffedacaa" : "#fbd7ae44";
    g.fillRect(x, 490 + y, random() * 36, random() * 2);
  }
  function pine(x: number, y: number, h: number) {
    g.fillRect(x - h * 0.012, y - h, h * 0.024, h);
    for (let i = 1; i <= 16; i++) {
      const w = (h * i) / 100;
      g.beginPath();
      g.moveTo(x, y - h + i * h * 0.049 - h * 0.06);
      g.lineTo(x - w, y - h + i * h * 0.05 + h * 0.09);
      g.lineTo(x + w, y - h + i * h * 0.05 + h * 0.09);
      g.fill();
    }
  }
  for (const side of [-1, 1]) {
    g.fillStyle = side === 1 ? "#133e41" : "#1c3645";
    for (let i = 0; i < 420; i++) {
      const x = side === 1 ? i : 1024 - i,
        y = 510 + i * 0.57 + (side === 1 ? 0 : 60) + Math.sin(i / 50) * 20;
      g.fillRect(x - 1, y, 3, 300);
      if (random() < 0.19) pine(x, y + 15, (420 - i) * random() * 0.72);
    }
  }
  return c;
}
