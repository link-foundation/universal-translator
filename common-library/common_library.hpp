// Common library operations for C++.
#pragma once

#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

inline void print_line(const std::string &text) { std::cout << text << "\n"; }

inline void write_text(const std::string &text) { std::cout << text; }

inline void write_integer(long long integer) { std::cout << integer; }

inline void end_line() { std::cout << "\n"; }

inline std::vector<std::string> &ut_argument_values() {
    static std::vector<std::string> values;
    return values;
}

inline void ut_set_process_arguments(int count, char **values) {
    ut_argument_values().assign(values, values + count);
}

inline std::vector<std::string> process_arguments(bool include_program) {
    const auto &values = ut_argument_values();
    const auto first = values.begin() + (!include_program && !values.empty());
    return std::vector<std::string>(first, values.end());
}

inline std::string read_character() {
    int lead = std::cin.get();
    if (lead == std::char_traits<char>::eof()) return "";
    int width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4;
    std::string text(1, static_cast<char>(lead));
    for (int i = 1; i < width; ++i) {
        char next;
        if (!std::cin.get(next)) throw std::runtime_error("Truncated UTF-8 character");
        text.push_back(next);
    }
    return text;
}

inline std::string read_line() {
    std::string line;
    std::getline(std::cin, line);
    if (!std::cin.eof() && !line.empty() && line.back() == '\r') {
        line.pop_back();
    }
    return line;
}

template <typename Buffer>
inline Buffer ut_read_contents(const std::string &path) {
    std::ifstream input(path, std::ios::binary);
    if (!input) {
        throw std::runtime_error("Could not open file for reading: " + path);
    }

    Buffer contents;
    for (char byte; input.get(byte);) {
        contents.push_back(static_cast<unsigned char>(byte));
    }
    if (!input.eof() || input.bad()) {
        throw std::runtime_error("Could not read bytes from " + path);
    }
    return contents;
}

inline std::string read_file(const std::string &path) {
    return ut_read_contents<std::string>(path);
}

inline std::vector<std::string> read_file_lines(const std::string &path) {
    std::ifstream input(path, std::ios::binary);
    if (!input) throw std::runtime_error("Could not open file for reading: " + path);
    std::vector<std::string> lines;
    for (std::string line; std::getline(input, line);) {
        if (!input.eof() && !line.empty() && line.back() == '\r') line.pop_back();
        lines.push_back(line);
    }
    if (!input.eof() || input.bad()) throw std::runtime_error("Could not read lines from " + path);
    return lines;
}

inline std::vector<int> read_file_bytes(const std::string &path) {
    return ut_read_contents<std::vector<int>>(path);
}

inline void ut_store_text(const std::string &path, const std::string &text, std::ios::openmode mode) {
    std::ofstream output(path, std::ios::binary | mode);
    if (!output) {
        throw std::runtime_error("Could not open file for writing: " + path);
    }
    output.write(text.data(), text.size());
    output.close();
    if (!output) {
        throw std::runtime_error("Could not write bytes to " + path);
    }
}

inline void write_file(const std::string &path, const std::string &text) {
    ut_store_text(path, text, std::ios::trunc);
}

inline void append_file(const std::string &path, const std::string &text) {
    ut_store_text(path, text, std::ios::app);
}

inline void write_file_bytes(const std::string &path, const std::vector<int> &bytes) {
    std::string payload;
    payload.reserve(bytes.size());
    for (const int byte : bytes) {
        if (byte < 0 || byte > 255) {
            throw std::out_of_range("File byte values must be integers from 0 to 255");
        }
        payload.push_back(static_cast<unsigned char>(byte));
    }

    write_file(path, payload);
}
