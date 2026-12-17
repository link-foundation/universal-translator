// Leap year in GameMaker Language

function is_leap_year(year) {
    return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
}

for (var year = 1896; year < 1913; year += 1) {
    if (is_leap_year(year)) {
        show_debug_message(string(year) + " is a leap year");
    } else {
        show_debug_message(string(year) + " is not a leap year");
    }
}
