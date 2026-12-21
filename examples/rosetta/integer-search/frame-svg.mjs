const box = '0 0 480 480';

export function rodSvg(values) {
  const ticks = values.filter((unused, i) => i % 2 === 0);
  const codes = values.filter((unused, i) => i % 2 === 1);
  if (
    !ticks.every((ms) => ms === 250) ||
    !codes.every((code) => [124, 47, 45, 92].includes(code))
  ) {
    throw new Error('Invalid rod frame');
  }
  const glyphs = codes.map((code, i) => {
    const visible = codes.map((unused, j) => Number(i === j));
    return `<text x="240" y="240" opacity="${visible[0]}">${String.fromCodePoint(code)}<animate attributeName="opacity" calcMode="discrete" dur="${ticks.length * ticks[i]}ms" values="${visible.join(';')}" repeatCount="indefinite"/></text>`;
  });
  return {
    box,
    body: `<rect width="480" height="480" fill="#10182d"/>
<circle cx="240" cy="240" r="151" fill="#14223c" stroke="#304462" stroke-width="2"/>
<g fill="#89f7d8" font-family="monospace" font-size="192" text-anchor="middle" dominant-baseline="central">
${glyphs.join('\n')}</g>`,
  };
}

export function barsSvg(values) {
  const bars = [];
  for (let first = 0; first < values.length; first += 41) {
    const hue = values[first];
    const y = values.slice(first + 1, first + 41);
    const id = `bar${bars.length}`;
    bars.push(`<linearGradient id="${id}" x2="0" y2="1">
<stop stop-color="hsl(${hue},90%,74%)"/>
<stop offset=".08" stop-color="hsl(${hue},82%,40%)"/>
<stop offset=".37" stop-color="hsl(${hue},96%,73%)"/>
<stop offset=".48" stop-color="white"/>
<stop offset=".51" stop-color="hsl(${hue},95%,35%)"/>
<stop offset=".82" stop-color="hsl(${hue},90%,13%)"/>
<stop offset="1" stop-color="hsl(${hue},92%,56%)"/></linearGradient>
<rect width="480" height="40" fill="url(#${id})" y="${y[0]}">
<animate attributeName="y" values="${[...y, y[0]].join(';')}" dur="4s" repeatCount="indefinite"/></rect>`);
  }
  return {
    box,
    body: `<rect width="480" height="480" fill="#070818"/>\n${bars.join('\n')}`,
  };
}

function move(points) {
  return `<animateTransform attributeName="transform" type="translate" dur="10s" values="${points.join(';')}" repeatCount="indefinite"/>`;
}

export function snailSvg(values) {
  const steps = [];
  const head = [];
  const shell = [];
  for (let i = 0; i < values.length; i += 3) {
    const [x, reach, rise] = values.slice(i, i + 3);
    steps.push(`${x} 300`);
    head.push(`${reach} ${-rise}`);
    shell.push(`${-reach / 2} ${rise / 3}`);
  }
  return {
    box,
    body: `<rect width="480" height="480" fill="#faeac1"/>
<circle cx="344" cy="111" r="53" fill="#ffb562"/>
<path fill="#bed9bb" d="M0 164Q85 138 201 231T480 158V320H0Z"/>
<path fill="#6ba99b" d="M0 260Q100 278 280 218T480 251V320H0Z"/>
<path fill="#244f53" d="M0 300H480V480H0Z"/>
<path stroke="#407774" stroke-width="5" stroke-linecap="round" d="M40 345h65m40 47h32m52-60h81m38 96h89M80 443h28m210-72h49"/>
<g>${move(steps)}
<ellipse cx="92" cy="2" rx="105" ry="7" fill="#143d40"/>
<g fill="#c1df6d" stroke="#233d3f" stroke-width="5" stroke-linejoin="round">
<path d="M0 -3Q26 -7 66 -55L143 -59Q161 -24 193 -21Q213 -9 187 -2Q88 5 0 -3Z"/>
<g>${move(head)}
<path d="M92 -21Q130 -31 144 -69A29 29 0 1 1 191 -50Q169 -30 153 -1L129 -2Z" stroke="none"/>
<path d="M159 -89L151 -119M181 -89L196 -119" stroke-width="7"/>
<circle cx="151" cy="-119" r="11" fill="white"/><circle cx="196" cy="-119" r="11" fill="white"/>
<circle cx="155" cy="-119" r="2"/><circle cx="200" cy="-119" r="2"/>
<path d="M178 -65Q187 -55 198 -68" fill="none" stroke-linecap="round"/>
</g></g>
<g>${move(shell)}
<circle cx="86" cy="-86" r="68" fill="#f29054" stroke="#233d3f" stroke-width="6"/>
<path d="M92 -87C86 -103 64 -89 74 -74C96 -45 133 -78 112 -111C85 -151 21 -106 52 -57Q85 -8 140 -49" fill="none" stroke="#a63c30" stroke-width="10" stroke-linecap="round"/>
<path d="M40 -113Q56 -142 90 -140" fill="none" stroke="#ffd095" stroke-width="7" stroke-linecap="round"/>
</g></g>`,
  };
}
