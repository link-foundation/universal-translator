"""Archive #104's inherited GitHub conversations or inspect one thread offline."""

import gzip
import json
from pathlib import Path
import subprocess
import sys

repo = "link-foundation/universal-translator"
root = Path(__file__).resolve().parents[2]
out = root / "dev/log/issues/104/pulls/105/history"
archive = out / "threads.jsonl.gz"


def fetch(endpoint, *args):
    pages = subprocess.check_output(
        ["gh", "api", "--paginate", "--slurp", endpoint, *args]
    )
    return json.loads(pages)


def rest(endpoint):
    return [
        item
        for page in fetch(f"repos/{repo}/{endpoint}per_page=100")
        for item in page
    ]


def refresh():
    pulls = {
        p["number"]: p
        for p in rest("pulls?state=closed&")
        if p["merged_at"] and p["number"] < 105
    }
    issues = {
        i["number"]: i
        for i in rest("issues?state=closed&")
        if "pull_request" not in i and i["number"] < 104
    }
    query = """
    query($endCursor: String) {
      repository(owner:"link-foundation", name:"universal-translator") {
        issues(first:100, after:$endCursor, states:CLOSED) {
          pageInfo {hasNextPage endCursor}
          nodes {
            number
            timelineItems(last:1, itemTypes:[CLOSED_EVENT]) {
              nodes {
                ... on ClosedEvent {
                  createdAt
                  closer {__typename ... on PullRequest { number mergedAt }}
                }
              }
            }
          }
        }
      }
    }"""
    records = [
        node
        for page in fetch("graphql", "-f", "query=" + query)
        for node in page["data"]["repository"]["issues"]["nodes"]
    ]
    comments = rest("issues/comments?")
    inline = rest("pulls/comments?")
    reviews = {n: rest(f"pulls/{n}/reviews?") for n in pulls}
    save(pulls, issues, records, comments, inline, reviews)


def save(pulls, issues, records, comments, inline, reviews):
    for record in records:
        if record["number"] in issues:
            issue = issues[record["number"]]
            event, = record["timelineItems"]["nodes"]
            closer = event["closer"]
            assert closer["__typename"] == "PullRequest"
            assert pulls[closer["number"]]["merged_at"] == closer["mergedAt"]
            issue["closure"] = event
    previous = (out / "../../../../99/pulls/102/history/merges.jsonl").read_text()
    for line in previous.splitlines():
        item = json.loads(line)
        assert issues[item["issue"]]["closure"]["closer"]["number"] == item["pr"]
        assert pulls[item["pr"]]["merge_commit_sha"] == item["commit"]
    data = []
    for n, item in sorted((pulls | issues).items()):
        item["conversation"] = [
            c for c in comments if c["issue_url"] == item["issue_url" if n in pulls else "url"]
        ]
        if n in pulls:
            item["reviews"] = reviews[n]
            item["inline"] = [c for c in inline if c["pull_request_url"] == item["url"]]
        else:
            assert "closure" in item and len(item["conversation"]) == item["comments"]
        data.append(json.dumps(item, ensure_ascii=False, separators=(",", ":")))
    archive.write_bytes(gzip.compress(("\n".join(data) + "\n").encode(), mtime=0))


def inspect(number):
    with gzip.open(archive, "rt") as records:
        for item in map(json.loads, records):
            if number == item["number"]:
                for entry in [item, *item["conversation"], *item.get("reviews", []),
                              *item.get("inline", [])]:
                    print(entry["html_url"], entry.get("title", ""), entry.get("path", ""))
                    print(entry.get("body") or "")
                return
    raise SystemExit(f"No archived thread #{number}")


if __name__ == "__main__":
    if sys.argv[1:] == ["--refresh"]:
        refresh()
    else:
        inspect(int(sys.argv[1]))
