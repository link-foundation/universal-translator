#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

queue_create
queue=$REPLY
queue_enqueue "$queue" 1
queue_enqueue "$queue" 2
queue_peek "$queue"
echo "$REPLY"
queue_dequeue "$queue"
echo "$REPLY"
queue_dequeue "$queue"
echo "$REPLY"
queue_size "$queue"
echo "$REPLY"
