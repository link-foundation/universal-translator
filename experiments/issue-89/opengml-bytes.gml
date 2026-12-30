// Reproduce the native byte and index conversions behind the input regressions.
// chr takes an unsigned octet. A negative argument produces NUL in this runner.
show_debug_message(ord(chr(195)));
show_debug_message(ord(chr(-61)));
show_debug_message(ord(string_char_at("é", 1)));
// string_pos returns an unsigned index. Mixing that type with 53-bit real
// integers before div can narrow this quotient to 134217727.
var digit = string_pos("f", "0123456789abcdef") - 1;
show_debug_message((9007199254740991 - digit) div 16);
digit = ord("f") - 87;
show_debug_message((9007199254740991 - digit) div 16);
