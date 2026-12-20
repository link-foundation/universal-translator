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
  const lines = plot.model
    ? modelLines(points, plot.model)
    : meshLines(points, plot);
  const radius =
    1.04 * Math.max(...points.map((point) => Math.hypot(...point)));
  const frames = plot.spin ? 36 : 1;
  const paths = Array.from({ length: frames }, (_, i) =>
    view(
      lines,
      Math.PI * (1 / 8 + (2 * i) / frames),
      plot.model === 'cube' ? 0 : 0.45
    )
  );
  const motion = plot.spin
    ? `<animate attributeName="d" values="${[...paths, paths[0]].join(';')}" dur="8s" repeatCount="indefinite"/>`
    : '';
  return {
    box: [-radius, -radius, 2 * radius, 2 * radius].join(' '),
    body: `<path d="${paths[0]}" fill="none" stroke="#184d74" stroke-width="${radius / 145}" stroke-linejoin="round">${motion}</path>`,
  };
}

function modelLines(points, model) {
  if (model === 'quads') {
    return Array.from({ length: points.length / 4 }, (_, i) => [
      ...points.slice(i * 4, i * 4 + 4),
      points[i * 4],
    ]);
  }
  if (model === 'aircraft') {
    return [
      points.slice(0, points.length / 2),
      points.slice(points.length / 2),
    ];
  }
  const lines = [];
  for (let i = 0; i + 8 <= points.length; i += 8) {
    for (let j = 0; j < 8; j++) {
      for (const delta of [1, 2, 4]) {
        if ((j & delta) === 0) {
          lines.push([points[i + j], points[i + j + delta]]);
        }
      }
    }
  }
  if (model === 'house') {
    for (let i = 4; i < 8; i++) {
      lines.push([points[i], points.at(-1)]);
    }
  }
  return lines;
}
