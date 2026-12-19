#!/usr/bin/env bash
for (( root = 1; root <= 10; root += 1 )); do
    square=$(( root * root ))
    printf '%s\n' "$square"
done
