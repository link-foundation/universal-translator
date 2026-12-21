// The shortest text that reads back as the same real.
function ut_real_text(ut_number) {
    var ut_special = string_format(ut_number, 0, 0);
    if (ut_special == "inf") return "Infinity";
    if (ut_special == "-inf") return "-Infinity";
    if (ut_special == "nan" || ut_special == "-nan") return "NaN";
    var ut_m = abs(ut_number);
    if (ut_m < 9007199254740992.0 && floor(ut_m) == ut_m) return ut_special;
    var ut_result = "";
    if (ut_number < 0) ut_result = "-";

    // Normalize with exact powers of two. Stop at the subnormal spacing.
    var ut_shift = 0;
    while (ut_m >= 9007199254740992.0) {
        ut_m = ut_m * 0.5;
        ut_shift += 1;
    }
    while (ut_m < 4503599627370496.0 && ut_shift > -1074) {
        ut_m = ut_m * 2;
        ut_shift -= 1;
    }
    var ut_even = (ut_m == 2 * floor(ut_m / 2));
    var ut_lower = 2;
    if (ut_m == 4503599627370496.0 && ut_shift > -1074) ut_lower = 1;
    var ut_places = 0;
    if (ut_shift < 2) ut_places = 2 - ut_shift;

    // Scale the lower midpoint, value and upper midpoint to whole
    // decimal digits. The 800-place rows hold at most 769 digits.
    var ut_digits = array_create(2400, 0);
    var ut_top = 0;
    var ut_i = 0;
    for (var ut_row = 0; ut_row <= 1600; ut_row += 800) {
        var ut_rest = ut_m;
        var ut_carry = 0;
        if (ut_row == 0) ut_carry = -ut_lower;
        if (ut_row == 1600) ut_carry = 2;
        var ut_size = 0;
        while (ut_rest > 0 || ut_carry > 0) {
            var ut_next = floor(ut_rest / 10);
            ut_carry += 4 * (ut_rest - ut_next * 10);
            ut_rest = ut_next;
            ut_digits[ut_row + ut_size] = ut_carry - 10 * floor(ut_carry / 10);
            ut_carry = floor(ut_carry / 10);
            ut_size += 1;
        }
        var ut_steps = abs(ut_shift - 2);
        while (ut_steps > 0) {
            var ut_factor = 1;
            for (ut_i = 0; ut_i < 14 && ut_steps > 0; ut_i += 1) {
                if (ut_places > 0) ut_factor *= 5;
                else ut_factor *= 2;
                ut_steps -= 1;
            }
            ut_carry = 0;
            for (ut_i = 0; ut_i < ut_size || ut_carry > 0; ut_i += 1) {
                ut_carry += ut_digits[ut_row + ut_i] * ut_factor;
                ut_digits[ut_row + ut_i] = ut_carry - 10 * floor(ut_carry / 10);
                ut_carry = floor(ut_carry / 10);
            }
            ut_size = ut_i;
        }
        ut_top = ut_size;
    }

    // Test the two nearest decimals at each precision. Include midpoint
    // ties only for even mantissas and prefer an even last decimal digit.
    var ut_pos = ut_top;
    while (ut_pos > 0) {
        ut_pos -= 1;
        var ut_bump = ut_pos;
        while (ut_digits[800 + ut_bump] == 9) ut_bump += 1;
        var ut_down = 0;
        var ut_up = 0;
        var ut_half = -1;
        if (ut_pos > 0) ut_half = 0;
        for (ut_i = ut_top; ut_i >= 0; ut_i -= 1) {
            var ut_digit = ut_digits[800 + ut_i];
            var ut_floor = 0;
            var ut_ceil = 0;
            if (ut_i >= ut_pos) ut_floor = ut_digit;
            if (ut_i > ut_bump) ut_ceil = ut_digit;
            if (ut_i == ut_bump) ut_ceil = ut_digit + 1;
            if (ut_down == 0) ut_down = ut_floor - ut_digits[ut_i];
            if (ut_up == 0) ut_up = ut_digits[1600 + ut_i] - ut_ceil;
            if (ut_half == 0 && ut_i < ut_pos) {
                ut_half = ut_digit;
                if (ut_i == ut_pos - 1) ut_half -= 5;
            }
        }
        var ut_fits = (ut_down > 0 || (ut_down == 0 && ut_even));
        var ut_last = ut_digits[800 + ut_pos];
        var ut_odd = (ut_last != 2 * floor(ut_last / 2));
        if ((ut_up > 0 || (ut_up == 0 && ut_even)) &&
            (!ut_fits || ut_half > 0 || (ut_half == 0 && ut_odd))) {
            ut_digits[800 + ut_bump] += 1;
            for (ut_i = ut_pos; ut_i < ut_bump; ut_i += 1) ut_digits[800 + ut_i] = 0;
            break;
        }
        if (ut_fits) break;
    }
    while (ut_digits[800 + ut_top] == 0) ut_top -= 1;
    while (ut_digits[800 + ut_pos] == 0) ut_pos += 1;
    var ut_point = ut_top + 1 - ut_places;
    var ut_scientific = (ut_point <= -6 || ut_point > 21);
    var ut_dot = ut_places;
    if (ut_scientific) ut_dot = ut_top;
    if (ut_dot > ut_top) ut_top = ut_dot;
    if (ut_dot < ut_pos) ut_pos = ut_dot;
    for (ut_i = ut_top; ut_i >= ut_pos; ut_i -= 1) {
        ut_result += string_format(ut_digits[800 + ut_i], 0, 0);
        if (ut_i == ut_dot && ut_i > ut_pos) ut_result += ".";
    }
    if (ut_scientific) {
        if (ut_point < 1) ut_result += "e-";
        else ut_result += "e+";
        ut_result += string_format(abs(ut_point - 1), 0, 0);
    }
    return ut_result;
}

// Convert temperatures between Celsius and Fahrenheit
function to_fahrenheit(celsius) {
    return (celsius * 9.0) / 5.0 + 32.0;
}

function to_celsius(fahrenheit) {
    return ((fahrenheit - 32.0) * 5.0) / 9.0;
}

show_debug_message(ut_real_text(to_fahrenheit(37.5)));
show_debug_message(ut_real_text(to_fahrenheit(-17.5)));
show_debug_message(ut_real_text(to_celsius(99.5)));
show_debug_message(ut_real_text(to_celsius(0.5)));
