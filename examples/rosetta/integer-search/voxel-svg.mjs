// Orthographic view from positive x, y and z. Sort unit cubes back to
// front before drawing the three faces that can be visible to the eye.
export function voxelSvg({ size }, values) {
  const cells = [];
  for (let i = 0; i < values.length; i += 3) {
    const [x, y, z] = values.slice(i, i + 3);
    cells.push({ depth: x + y + z, u: 1.732 * (x - y), v: x + y - 2 * z });
  }
  cells.sort((a, b) => a.depth - b.depth);
  const extent = 2 * size + 0.25;
  return {
    box: [-extent, -extent, 2 * extent, 2 * extent].join(' '),
    body: `<defs>
<g id="unit" stroke="#1b4468" stroke-linejoin="round" stroke-width="0.035">
<path fill="#94e0d5" d="M0 -2L1.732 -1 0 0 -1.732 -1Z"/>
<path fill="#3ba9a4" d="M0 0L1.732 -1 1.732 1 0 2Z"/>
<path fill="#1b6788" d="M0 0L-1.732 -1 -1.732 1 0 2Z"/>
</g></defs>
${cells.map(({ u, v }) => `<use href="#unit" x="${u}" y="${v}"/>`).join('\n')}`,
  };
}
