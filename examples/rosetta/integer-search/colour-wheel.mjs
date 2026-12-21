// Brightness 240 permits exact integer interpolation over 10 radial
// steps and 6 hue steps per sector. Hue runs counterclockwise from red.
function wheel() {
  const pixels = [0xf0f0f0];
  for (let ring = 1; ring <= 10; ring++) {
    const min = 240 - 24 * ring;
    const stops = [
      [240, min, min],
      [240, 240, min],
      [min, 240, min],
      [min, 240, 240],
      [min, min, 240],
      [240, min, 240],
    ];
    for (let hue = 0; hue < 36; hue++) {
      const index = Math.floor(hue / 6);
      const next = stops[(index + 1) % 6];
      pixels.push(
        stops[index].reduce(
          (n, c, i) => 256 * n + c + ((next[i] - c) * (hue % 6)) / 6,
          0
        )
      );
    }
  }
  return pixels;
}

export const colourWheel = {
  pageid: 11385,
  revision: 419306,
  plot: { kind: 'wheel' },
  expected: wheel(),
  js: `console.log(240 * 65793);
for (let s = 1; s <= 10; s++) {
  for (let h = 0; h < 36; h++) {
    let rgb = 0;
    for (let phase = 30; phase > 0; phase -= 12) {
      let k = (h + phase) % 36;
      if (k > 12) {
        k = 24 - k;
      }
      if (k > 6) {
        k = 6;
      }
      if (k < 0) {
        k = 0;
      }
      rgb = 256 * rgb + 240 - 4 * s * k;
    }
    console.log(rgb);
  }
}`,
  python: `center = 240 * 65793
print(center)
chroma = 24
while chroma <= 240:
    low = 240 - chroma
    step = chroma // 6
    sector = 0
    while sector < 6:
        rising = low
        falling = 240
        index = 0
        while index < 6:
            r = low
            g = low
            b = low
            if sector == 0:
                r = 240
                g = rising
            if sector == 1:
                r = falling
                g = 240
            if sector == 2:
                g = 240
                b = rising
            if sector == 3:
                g = falling
                b = 240
            if sector == 4:
                r = rising
                b = 240
            if sector == 5:
                r = 240
                b = falling
            head = r * 256
            pair = head + g
            scaled = pair * 256
            pixel = scaled + b
            print(pixel)
            rising = rising + step
            falling = falling - step
            index = index + 1
        sector = sector + 1
    chroma = chroma + 24`,
};

export function wheelSvg(values) {
  const paths = [];
  const point = (radius, degrees) => {
    const angle = (Math.PI * degrees) / 180;
    return `${(radius * Math.cos(angle)).toFixed(4)} ${(-radius * Math.sin(angle)).toFixed(4)}`;
  };
  const color = (i) => `#${values[i].toString(16).padStart(6, '0')}`;
  // Overpaint the centers of the wedges with successive smaller rings.
  for (let ring = 10; ring > 0; ring--) {
    const r = ring + 0.5;
    for (let hue = 0; hue < 36; hue++) {
      const fill = color(1 + (ring - 1) * 36 + hue);
      const arc = `M0 0 L${point(r, 10 * hue - 5)} A${r} ${r} 0 0 0 ${point(r, 10 * hue + 5)}Z`;
      paths.push(
        `<path d="${arc}" fill="${fill}" stroke="${fill}" stroke-width="0.025"/>`
      );
    }
  }
  return {
    box: '-11 -11 22 22',
    body: `${paths.join('\n')}\n<circle r="0.5" fill="${color(0)}"/>`,
  };
}
