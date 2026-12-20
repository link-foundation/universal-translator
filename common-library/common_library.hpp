// Common library operations for C++.
#pragma once

#include <algorithm>
#include <cstdint>
#include <fcntl.h>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <sys/stat.h>
#include <unistd.h>
#include <vector>

inline void print_line(const std::string &text) { std::cout << text << "\n"; }

inline void write_text(const std::string &text) { std::cout << text; }

inline void write_integer(long long integer) { std::cout << integer; }

inline void end_line() { std::cout << "\n"; }

inline bool is_file(const std::string &path) {
    std::error_code error;
    return std::filesystem::is_regular_file(path, error);
}

inline bool is_directory(const std::string &path) {
    std::error_code error;
    return std::filesystem::is_directory(path, error);
}

inline bool is_symlink(const std::string &path) {
    std::error_code error;
    return std::filesystem::is_symlink(path, error);
}

inline std::vector<std::string> list_directory(const std::string &path) {
    std::vector<std::string> names;
    for (const auto &entry : std::filesystem::directory_iterator(path)) {
        names.push_back(entry.path().filename().u8string());
    }
    std::sort(names.begin(), names.end());
    return names;
}

inline std::string real_path(const std::string &path) {
    return std::filesystem::canonical(path).u8string();
}

inline long long file_size(const std::string &path) {
    return std::filesystem::file_size(path);
}

inline void make_directory(const std::string &path) {
    std::filesystem::create_directory(path);
}

inline void remove_file(const std::string &path) {
    if (unlink(path.c_str()) != 0) throw std::runtime_error("Cannot unlink " + path);
}

inline void remove_directory(const std::string &path) {
    if (rmdir(path.c_str()) != 0) throw std::runtime_error("Cannot remove directory " + path);
}

inline void rename_path(const std::string &path, const std::string &destination) {
    std::filesystem::rename(path, destination);
}

inline bool try_truncate_file(const std::string &path, long long size) {
    if (size < 0) return false;
    int fd = open(path.c_str(), O_WRONLY | O_NONBLOCK);
    if (fd < 0) return false;
    struct stat info;
    bool shortened = fstat(fd, &info) == 0 && S_ISREG(info.st_mode) && size < info.st_size
        && ftruncate(fd, static_cast<off_t>(size)) == 0;
    return close(fd) == 0 && shortened;
}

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

inline std::vector<std::int64_t> read_wide_file_bytes(const std::string &path) {
    return ut_read_contents<std::vector<std::int64_t>>(path);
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

template <typename Integer>
inline void ut_write_file_bytes(const std::string &path, const std::vector<Integer> &bytes) {
    std::string payload;
    payload.reserve(bytes.size());
    for (const Integer byte : bytes) {
        if (byte < 0 || byte > 255) {
            throw std::out_of_range("File byte values must be integers from 0 to 255");
        }
        payload.push_back(static_cast<unsigned char>(byte));
    }

    write_file(path, payload);
}

inline void write_file_bytes(const std::string &path, const std::vector<int> &bytes) {
    ut_write_file_bytes(path, bytes);
}

inline void write_file_bytes(const std::string &path, const std::vector<std::int64_t> &bytes) {
    ut_write_file_bytes(path, bytes);
}

inline void write_file_bytes(const std::string &path, std::initializer_list<int> bytes) {
    ut_write_file_bytes(path, std::vector<int>(bytes));
}
