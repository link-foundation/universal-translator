#!/usr/bin/env bash
# Universal Translator bounded random operation: ut_random_below2
ut_random_below2() {
    local limit=$1 cutoff draw
    if [[ -n ${UT_NATIVE_RANDOM_PROGRESS-} ]]; then
        ut_host_random_below "$limit"
        return
    fi
    cutoff=$((2147483648 - 2147483648 % limit))
    while :; do
        draw=$(((RANDOM << 16) | (RANDOM << 1) | (RANDOM & 1)))
        if (( draw < cutoff )); then
            REPLY=$((draw % limit))
            return
        fi
    done
}

while (( 1 )); do
    ut_random_below2 20
    candidate=$REPLY
    echo "$candidate"
    if (( candidate == 10 )); then
        break
    fi
    ut_random_below2 20
    echo "$REPLY"
done
