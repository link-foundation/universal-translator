#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

ut_fn_apply() {
    local ut_fn_env=$1 ut_fn_arg=$2
    map_get "$ut_fn_env" 'tag'
    if (( REPLY == 0 )); then
        ut_fn_eval0 "$ut_fn_env" "$ut_fn_arg"; return
    fi
    REPLY=0; return
}

ut_fn_make0() {
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 0
    REPLY=$ut_fn_env; return
}

ut_fn_eval0() {
    local ut_fn_env=$1 value=$2
    REPLY=$((value * 3)); return
}

apply_to_each() {
    local callback=$1
    local values=(1 2 3)
    local index
    for (( index = 0; index < ${#values[@]}; index++ )); do
        local value=$((values[index]))
        ut_fn_apply "$callback" "$value"
        echo "$REPLY"
    done
}

ut_fn_make0
apply_to_each "$REPLY"
