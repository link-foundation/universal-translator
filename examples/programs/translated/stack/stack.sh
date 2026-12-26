#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

stack_create
stack=$REPLY
stack_push "$stack" 1
stack_push "$stack" 2
stack_peek "$stack"
echo "$REPLY"
stack_pop "$stack"
echo "$REPLY"
stack_pop "$stack"
echo "$REPLY"
stack_size "$stack"
echo "$REPLY"
