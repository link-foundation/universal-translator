// Copy the entire input file to a new file without changing its bytes.

const common_library = @import("common_library.zig");

pub fn main() void {
    defer common_library.releaseInput();
    const contents: []const u8 = common_library.readFile("input.txt");
    common_library.writeFile("output.txt", contents);
}
