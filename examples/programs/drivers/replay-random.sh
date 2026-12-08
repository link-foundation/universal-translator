# shellcheck shell=bash

ut_random_fixture_failure() {
    builtin printf '%s' "$1" >> "$UT_NATIVE_RANDOM_PROGRESS"
    builtin printf '%s\n' "$2" >&2
    # $$ is the original Bash process even inside command substitution.
    builtin kill -TERM "$$"
    exit 1
}

ut_host_random_below() {
    local limit=$1 progress
    local -a values
    progress=$(<"$UT_NATIVE_RANDOM_PROGRESS") || return 1
    if [[ $limit != "$UT_NATIVE_RANDOM_BOUND" ]]; then
        ut_random_fixture_failure B 'random draw bound differs from fixture'
    fi
    IFS=, builtin read -r -a values <<< "$UT_NATIVE_RANDOM_VALUES"
    local offset=${#progress}
    if (( offset >= ${#values[@]} )); then
        ut_random_fixture_failure E 'random draw after fixture exhaustion'
    fi
    REPLY=${values[offset]}
    builtin printf + >> "$UT_NATIVE_RANDOM_PROGRESS"
}
