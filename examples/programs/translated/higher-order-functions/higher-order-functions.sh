#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

ut_fn_apply() {
    local ut_fn_env=$1 ut_fn_arg=$2
    map_get "$ut_fn_env" 'tag'
    if (( REPLY == 0 )); then
        ut_fn_eval0 "$ut_fn_env" "$ut_fn_arg"; return
    fi
    map_get "$ut_fn_env" 'tag'
    if (( REPLY == 1 )); then
        double "$ut_fn_arg"; return
    fi
    REPLY=0; return
}

ut_fn_make0() {
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 0
    REPLY=$ut_fn_env; return
}

ut_fn_make1() {
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 1
    REPLY=$ut_fn_env; return
}

ut_fn_eval0() {
    local ut_fn_env=$1 value=$2
    REPLY=$((value + 3)); return
}

double() {
    local value=$1
    REPLY=$((value * 2)); return
}

apply_twice() {
    local callback=$1 value=$2
    ut_fn_apply "$callback" "$value"
    ut_fn_apply "$callback" "$REPLY"; return
}

ut_fn_make1
operation=$REPLY
apply_twice "$operation" 7
echo "$REPLY"
ut_fn_make0
apply_twice "$REPLY" 7
echo "$REPLY"
