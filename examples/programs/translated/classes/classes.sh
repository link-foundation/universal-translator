#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

ut_obj_new436f756e746572() {
    local value=$1
    map_create
    local ut_obj_self=$REPLY
    map_set "$ut_obj_self" 'tag' 0
    map_set "$ut_obj_self" '.value' "$value"
    REPLY=$ut_obj_self; return
}

ut_obj_body0v696e637265617365() {
    local ut_obj_self=$1 amount=$2
    map_get "$ut_obj_self" '.value'
    map_set "$ut_obj_self" '.value' $((REPLY + amount))
    REPLY=0; return
}

ut_obj_body0r72656164() {
    local ut_obj_self=$1
    map_get "$ut_obj_self" '.value'; return
}

ut_obj_call696e637265617365() {
    local ut_obj_self=$1 ut_obj_arg1=$2
    map_get "$ut_obj_self" 'tag'
    if (( REPLY == 0 )); then
        ut_obj_body0v696e637265617365 "$ut_obj_self" "$ut_obj_arg1"; return
    fi
    map_get "$ut_obj_self" 'missing method'; return
}

ut_obj_call72656164() {
    local ut_obj_self=$1
    map_get "$ut_obj_self" 'tag'
    if (( REPLY == 0 )); then
        ut_obj_body0r72656164 "$ut_obj_self"; return
    fi
    map_get "$ut_obj_self" 'missing method'; return
}

ut_obj_new436f756e746572 3
first=$REPLY
ut_obj_new436f756e746572 7
second=$REPLY
ut_obj_call696e637265617365 "$first" 2
ut_obj_call72656164 "$first"
echo "$REPLY"
ut_obj_call72656164 "$second"
echo "$REPLY"
