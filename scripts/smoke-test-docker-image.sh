#!/usr/bin/env bash
# Checks that a built image translates through its CLI and answers over HTTP.
#
# Usage: bash scripts/smoke-test-docker-image.sh <image> (requires docker, curl and jq)
set -euo pipefail

image="${1:?usage: smoke-test-docker-image.sh <image>}"
container="smoke-test-$$"
languages="$(mktemp)"
# The server container is removed even when a check fails.
trap 'docker rm -f "$container" > /dev/null 2>&1 || true; rm -f "$languages"' EXIT

echo 'console.log("Hi");' |
  docker run --rm -i "$image" translate javascript python - |
  grep -F 'print("Hi")'
docker run -d --name "$container" -p 8080:8080 "$image"
for _ in $(seq 1 30); do
  curl -fsS http://localhost:8080/languages > "$languages" && break
  sleep 1
done
grep -qF '"python"' "$languages"
curl -fsS -H 'content-type: application/json' \
  -d '{"source":"console.log(\"Hi\");","from":"javascript","to":"rust"}' \
  http://localhost:8080/translate | grep -F 'println!'

# Check the same request and response contract through both image entry points.
post_json() {
  curl -fsS -H 'content-type: application/json' -d "$2" "http://localhost:8080/$1"
}

check_json() {
  docker run --rm -i "$image" "$1" - <<< "$2" | jq -e "$3" >/dev/null
  post_json "$1" "$2" | jq -e "$3" >/dev/null
}

echo 'Checking incomplete forward translation and reverse translation'
check_json live '{"from":"javascript","to":"python","source":"console.log(1 + );","execute":false}' \
  '(.output | test("^print\\(1 \\+ \\)\\s*$")) and (.views[0].meta | contains("missing"))'
if [[ ${UT_TRANSLATION_ONLY:-} == 1 ]]; then
  check_json live '{"from":"javascript","to":"python","source":"print(42)","reverse":true,"execute":false}' \
    '(.left | contains("console.log(42);")) and (.right | contains("print(42)")) and
     (.views[0].meta | contains("program")) and .results == []'
else
  check_json live '{"from":"javascript","to":"python","source":"print(42)","reverse":true}' \
    '(.left | contains("console.log(42);")) and (.right | contains("print(42)")) and
     (.views[0].meta | contains("program")) and (.results | length == 2 and
     all(.[]; .backend == "wasm" and .output == "42\n"))'

  echo 'Checking default execution and JavaScript canvas output'
  check_execution() {
    local request="$1" condition="$2"
    shift 2
    jq -r '.source' <<< "$request" | docker run --rm -i "$image" execute "$@" |
      jq -e "$condition" >/dev/null
    post_json execute "$request" | jq -e "$condition" >/dev/null
  }

  check_execution '{"from":"python","source":"print(42)"}' \
    '.backend == "wasm" and .output == "42\n"' python -
  check_execution '{"from":"javascript","source":"canvas.getContext(\"2d\").fillRect(1,2,3,4);","backend":"javascript"}' \
    '.backend == "javascript" and (.image | startswith("data:image/png;base64,"))' \
    javascript - --backend javascript --timeout-ms 10000
fi

check_query() {
  docker run --rm -i "$image" simplify "$1" - <<< "$2" | grep -Fx "$3"
  post_json simplify "$(jq -nc --arg language "$1" --arg source "$2" '{language:$language,source:$source}')" |
    jq -e --arg expected "$3" '.output == $expected' >/dev/null
}

echo 'Checking query simplification'
check_query sql 'WHERE ok AND true' 'WHERE ok'
check_query graphql '{ name, email }' '{name email}'

echo 'Checking rules and vocabulary export'
check_json rules '{"rules":{"names":[{"find":"x","replace":"value"}]}}' \
  '.output | contains("names:")'
check_json standards '{"language":"python"}' \
  '.vocabulary | any(.concept == "functionKeyword")'
