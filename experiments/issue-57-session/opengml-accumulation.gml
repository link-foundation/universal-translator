// The OpenGML increment opcode changes the loop counter's numeric type.
// The second calculation retains the full precision of the operands.
for (var digit = 0; digit < 2; digit++) {
    if (digit == 1) {
        show_debug_message(2147483647 + digit);
    }
}
for (var place = 0; place < 2; place += 1) {
    if (place == 1) {
        show_debug_message(2147483647 + place);
    }
}
