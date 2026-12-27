export function shardSpec(tasks, label, shard = '1/1') {
  const [, position, total] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(shard) ?? [];
  const index = Number(position);
  const count = Number(total);
  if (!position || index > count || count > tasks.length) {
    throw new Error(
      `Invalid ${label} shard ${shard}. Use INDEX/COUNT with 1 <= INDEX <= COUNT <= ${tasks.length}.`
    );
  }
  return { index, count };
}

export function selectShard(tasks, label, shard) {
  const { index, count } = shardSpec(tasks, label, shard);
  return tasks.filter((_, offset) => offset % count === index - 1);
}
