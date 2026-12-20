function meshLines(points, { columns, closed }) {
  const paths = [];
  for (let i = 0; i < points.length; i += columns) {
    const row = points.slice(i, i + columns);
    paths.push(closed ? [...row, row[0]] : row);
  }
  for (let i = 0; i < columns; i++) {
    paths.push(points.filter((_, index) => index % columns === i));
  }
  return paths;
}

function view(lines, angle, slope) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const vertical = Math.sqrt(1 - slope * slope);
  return lines
    .map((line) =>
      line
        .map(([x, y, z], i) => {
          const u = x * c - y * s;
          const v = (x * s + y * c) * slope - z * vertical;
          return `${i === 0 ? 'M' : 'L'}${u.toFixed(2)} ${v.toFixed(2)}`;
        })
        .join('')
    )
    .join('');
}

export function meshSvg(plot, values) {
  const points = [];
  for (let i = 0; i < values.length; i += 3) {
    points.push(values.slice(i, i + 3));
  }
  const lines = meshLines(points, plot);
  const radius =
    1.04 * Math.max(...points.map((point) => Math.hypot(...point)));
  const frames = plot.spin ? 36 : 1;
  const paths = Array.from({ length: frames }, (_, i) =>
    view(lines, Math.PI * (1 / 8 + (2 * i) / frames), 0.45)
  );
  const motion = plot.spin
    ? `<animate attributeName="d" values="${[...paths, paths[0]].join(';')}" dur="8s" repeatCount="indefinite"/>`
    : '';
  return {
    box: [-radius, -radius, 2 * radius, 2 * radius].join(' '),
    body: `<path d="${paths[0]}" fill="none" stroke="#184d74" stroke-width="${radius / 145}" stroke-linejoin="round">${motion}</path>`,
  };
}
