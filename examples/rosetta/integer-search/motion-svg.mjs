export function motionSvg(kind, values) {
  if (kind === 'pendulum') {
    const positions = [...values, values[0]]
      .map((x) => x / 10)
      .map((x) => `${x} ${Math.sqrt(10000 ** 2 - x * x).toFixed(3)}`);
    const rod = positions.map((point) => `M0 0 L${point}`);
    return {
      box: '-5700 -400 11400 11400',
      body: `<circle r="130" fill="#184d74"/>
<path d="${rod[0]}" stroke="#184d74" stroke-width="54">
<animate attributeName="d" values="${rod.join(';')}" dur="6.3s" repeatCount="indefinite"/></path>
<g><animateTransform attributeName="transform" type="translate" values="${positions.join(';')}" dur="6.3s" repeatCount="indefinite"/>
<circle r="420" fill="#d3653d"/></g>`,
    };
  }
  const shapes = [];
  for (let i = 0; i < values.length; i += 3) {
    const [x, y, delay] = values.slice(i, i + 3);
    shapes.push(`<rect x="${-x}" y="${-y}" width="${2 * x}" height="${2 * y}">
<animate attributeName="stroke" begin="${delay}ms" dur="3.2s" values="#183350;#e9ad54;#42ddc7;#183350" repeatCount="indefinite"/></rect>`);
  }
  return {
    box: '-100 -100 200 200',
    body: `<rect x="-100" y="-100" width="200" height="200" fill="#081933"/>
<g fill="none" stroke="#183350" stroke-width="1.7">${shapes.join('\n')}</g>`,
  };
}
