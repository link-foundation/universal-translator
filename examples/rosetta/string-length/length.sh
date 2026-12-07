#!/usr/bin/env bash

report() {
    local sample=$1
    local scalars
    local octets
    scalars=$(LC_ALL='C.UTF-8'; builtin printf '%s' "${#sample}")
    octets=$(LC_ALL='C'; builtin printf '%s' "${#sample}")
    echo "$scalars"
    echo "$octets"
}

report 'møøse'
report '𝔘𝔫𝔦𝔠𝔬𝔡𝔢'
report 'J̲o̲s̲é̲'
report ''
