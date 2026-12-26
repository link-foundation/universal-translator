#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

ut_obj_new537175617265() {
    local side=$1
    map_create
    local ut_obj_self=$REPLY
    map_set "$ut_obj_self" 'tag' 0
    map_set "$ut_obj_self" '.side' "$side"
    REPLY=$ut_obj_self; return
}

ut_obj_body0r61726561() {
    local ut_obj_self=$1
    map_get "$ut_obj_self" '.side'
    local REPLY_1=$REPLY
    map_get "$ut_obj_self" '.side'
    REPLY=$((REPLY_1 * REPLY)); return
}

ut_obj_new52656374616e676c65() {
    local width=$1 height=$2
    map_create
    local ut_obj_self=$REPLY
    map_set "$ut_obj_self" 'tag' 1
    map_set "$ut_obj_self" '.width' "$width"
    map_set "$ut_obj_self" '.height' "$height"
    REPLY=$ut_obj_self; return
}

ut_obj_body1r61726561() {
    local ut_obj_self=$1
    map_get "$ut_obj_self" '.width'
    local REPLY_1=$REPLY
    map_get "$ut_obj_self" '.height'
    REPLY=$((REPLY_1 * REPLY)); return
}

ut_obj_call61726561() {
    local ut_obj_self=$1
    map_get "$ut_obj_self" 'tag'
    if (( REPLY == 0 )); then
        ut_obj_body0r61726561 "$ut_obj_self"; return
    fi
    map_get "$ut_obj_self" 'tag'
    if (( REPLY == 1 )); then
        ut_obj_body1r61726561 "$ut_obj_self"; return
    fi
    map_get "$ut_obj_self" 'missing method'; return
}

show_area() {
    local shape=$1
    ut_obj_call61726561 "$shape"
    echo "$REPLY"
}

ut_obj_new537175617265 4
show_area "$REPLY"
ut_obj_new52656374616e676c65 4 5
show_area "$REPLY"
