// A restart can leave one or more if arms to reach their enclosing loop.
export function wasmLoopAcrossIfs(frames) {
  const index = frames.findLastIndex(({ otherwise }) => !otherwise);
  const loop = frames[index];
  const depth = frames.length - 1 - index;
  return loop?.top && depth > 0 ? { loop, depth } : undefined;
}
