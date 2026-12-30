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
        square "$ut_fn_arg"; return
    fi
    map_get "$ut_fn_env" 'tag'
    if (( REPLY == 2 )); then
        add_one "$ut_fn_arg"; return
    fi
    REPLY=0; return
}

ut_fn_make0() {
    local ut_fn_slot0=$1 ut_fn_slot1=$2
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 0
    map_set "$ut_fn_env" '0' "$ut_fn_slot0"
    map_set "$ut_fn_env" '1' "$ut_fn_slot1"
    REPLY=$ut_fn_env; return
}

ut_fn_make1() {
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 1
    REPLY=$ut_fn_env; return
}

ut_fn_make2() {
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 2
    REPLY=$ut_fn_env; return
}

ut_fn_eval0() {
    local ut_fn_env=$1 value=$2
    map_get "$ut_fn_env" '1'
    local REPLY_1=$REPLY
    map_get "$ut_fn_env" '0'
    ut_fn_apply "$REPLY" "$value"
    ut_fn_apply "$REPLY_1" "$REPLY"; return
}

square() {
    local value=$1
    REPLY=$((value * value)); return
}

add_one() {
    local value=$1
    REPLY=$((value + 1)); return
}

compose() {
    local outer=$1 inner=$2
    ut_fn_make0 "$inner" "$outer"; return
}

ut_fn_make1
REPLY_1=$REPLY
ut_fn_make2
compose "$REPLY_1" "$REPLY"
square_after_add=$REPLY
ut_fn_make2
REPLY_1=$REPLY
ut_fn_make1
compose "$REPLY_1" "$REPLY"
add_after_square=$REPLY
ut_fn_apply "$square_after_add" 4
echo "$REPLY"
ut_fn_apply "$add_after_square" 4
echo "$REPLY"
compose "$square_after_add" "$add_after_square"
ut_fn_apply "$REPLY" 2
echo "$REPLY"
