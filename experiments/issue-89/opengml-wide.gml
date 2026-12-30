// % and div must not narrow a whole real before doing the arithmetic.
var state = 48271;
show_debug_message((state * 48271) % 2147483647);
show_debug_message((-5000000001) % 10);
show_debug_message(5000000001 div 10);
show_debug_message((-5000000001) div 10);
show_debug_message((5 % 3) * 2147483647);
show_debug_message(0.0625 == (1 / 16));
// OpenGML returns an int32 from buffer_peek even for an unsigned byte.
var handle = buffer_create(1, buffer_fixed, 1);
buffer_poke(handle, 0, buffer_u8, 2);
var byte_value = buffer_peek(handle, 0, buffer_u8);
buffer_delete(handle);
show_debug_message(4294967295 + byte_value);
show_debug_message(byte_value * 2147483647);
show_debug_message(4294967295 - byte_value);
