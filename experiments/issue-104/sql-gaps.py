"""Summarize distinct SQL target diagnostics in an aggregate Actions log."""
import collections
import json
import re
import sys

with open("docs/case-studies/issue-57/data/task-catalog.jsonl", encoding="utf8") as catalog:
    pages = {row["title"]: row["pageid"] for row in map(json.loads, catalog)}

gaps = collections.defaultdict(set)
shards = set()
diagnostic = re.compile(
    r"^\S+ (.*?) / (JavaScript|Rust) → sql: (?:sql does not support )?([^:]+)"
)
with open(sys.argv[1], encoding="utf8", errors="replace") as log:
    for line in log:
        shards.update(re.findall(r"shard (\d+)/64\b", line))
        match = diagnostic.search(line)
        if match:
            title, engine, reason = match.groups()
            gaps[(title, reason.strip())].add(engine)

print("Shard labels", len(shards))
print("Pages", len({pages[title] for title, _ in gaps}))
print("Distinct diagnostics by page, reason and engine", sum(map(len, gaps.values())))
print(collections.Counter(reason for _, reason in gaps))
for (title, reason), engines in sorted(gaps.items()):
    print(pages[title], title, reason, ",".join(sorted(engines)), sep="\t")
