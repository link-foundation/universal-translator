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
    local ut_fn_slot0=$1 ut_fn_slot1=$2
    map_create
    local ut_fn_env=$REPLY
    map_set "$ut_fn_env" 'tag' 0
    map_set "$ut_fn_env" '0' "$ut_fn_slot0"
    map_set "$ut_fn_env" '1' "$ut_fn_slot1"
    REPLY=$ut_fn_env; return
}

ut_fn_eval0() {
    local ut_fn_env=$1 value=$2
    map_get "$ut_fn_env" '0'
    local REPLY_1=$REPLY
    map_get "$ut_fn_env" '1'
    REPLY=$((value + REPLY_1 * REPLY)); return
}

make_adder() {
    local offset=$1
    local scale=2
    ut_fn_make0 "$offset" "$scale"
    local add=$REPLY
    REPLY=$add; return
}

make_adder 3
add_six=$REPLY
make_adder 5
add_ten=$REPLY
ut_fn_apply "$add_six" 10
echo "$REPLY"
ut_fn_apply "$add_ten" 10
echo "$REPLY"
ut_fn_apply "$add_six" 20
echo "$REPLY"
