var row = "";
for (var index = 1; index < 11; index += 1) {
    if (index % 5 == 0) {
        show_debug_message(row + string(index));
        row = "";
        continue;
    }
    row = row + string(index) + ", ";
}
