const std = @import("std");

var out: *std.Io.Writer = undefined;

// Convert temperatures between Celsius and Fahrenheit
fn toFahrenheit(celsius: f64) f64 {
    return celsius * 9.0 / 5.0 + 32.0;
}

fn toCelsius(fahrenheit: f64) f64 {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    out.print("{d}\n", .{toFahrenheit(37.5)}) catch {};
    out.print("{d}\n", .{toFahrenheit(-17.5)}) catch {};
    out.print("{d}\n", .{toCelsius(99.5)}) catch {};
    out.print("{d}\n", .{toCelsius(0.5)}) catch {};
}
