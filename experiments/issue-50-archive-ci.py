"""Preserve complete branch workflow logs and their source-SHA provenance."""

import hashlib
import json
from pathlib import Path
import subprocess
import zipfile


REPO = "link-foundation/universal-translator"
BRANCH = "issue-50-85fdb135c441"
DESTINATION = Path(__file__).resolve().parents[1] / "docs/case-studies/issue-50/data"
NAMES = {
    "Checks and release": "checks",
    "Example app": "app",
    "Security": "security",
    "Workflows": "workflows",
    "Broken Link Checker": "links",
}


def gh(*arguments):
    return subprocess.check_output(["gh", *arguments], text=True)


def main():
    response = gh(
        "api",
        f"repos/{REPO}/actions/runs?branch={BRANCH}&per_page=100",
        "--paginate",
        "--jq",
        ".workflow_runs[] | @json",
    )
    runs = [json.loads(line) for line in response.splitlines()]
    evidence = []
    for run in runs:
        record = {
            key: run[key]
            for key in (
                "id", "name", "head_sha", "created_at", "updated_at",
                "status", "conclusion", "html_url", "run_attempt",
            )
        }
        if run["status"] == "completed":
            name = NAMES.get(run["name"], "workflow")
            archive = DESTINATION / f"ci-{name}-{run['id']}.zip"
            if not archive.exists():
                partial = archive.with_suffix(".zip.part")
                with partial.open("wb") as output:
                    subprocess.run(
                        ["gh", "api", f"repos/{REPO}/actions/runs/{run['id']}/logs"],
                        stdout=output,
                        check=True,
                    )
                with zipfile.ZipFile(partial) as logs:
                    assert logs.testzip() is None, f"Corrupt workflow log: {partial}"
                partial.replace(archive)
                print(f"Archived {run['name']} {run['id']}", flush=True)
            with zipfile.ZipFile(archive) as logs:
                record["log_files"] = len(logs.infolist())
            record.update(
                archive=archive.name,
                sha256=hashlib.sha256(archive.read_bytes()).hexdigest(),
                bytes=archive.stat().st_size,
            )
        evidence.append(record)
    manifest = DESTINATION / "ci-workflow-history.json"
    manifest.write_text(json.dumps(evidence, indent=2) + "\n")
    print(f"Recorded {len(evidence)} workflow runs in {manifest.relative_to(DESTINATION)}")


if __name__ == "__main__":
    main()
