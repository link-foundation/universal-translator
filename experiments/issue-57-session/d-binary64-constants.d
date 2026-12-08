module d_binary64_constants;

import std.stdio : writefln;

pragma(inline, false)
double binary64(double value) {
    return value;
}

void main() {
    double left = 0.1;
    double right = 0.2;
    writefln("literal: %.17g", 0.1 + 0.2);
    writefln("explicit double: %.17g", cast(double) 0.1 + cast(double) 0.2);
    writefln("binary64 literals: %.17g", 0x1.999999999999ap-4 + 0x1.999999999999ap-3);
    writefln("double locals: %.17g", left + right);
    writefln("nested literals: %.17g", (1e16 + 1.0) - 1e16);
    writefln("nested casts: %.17g", cast(double) (1e16 + 1.0) - 1e16);
    writefln("literal arguments: %.17g", binary64(0.1) + binary64(0.2));
    writefln("nested arguments: %.17g", binary64(binary64(1e16) + binary64(1.0)) - binary64(1e16));
}
