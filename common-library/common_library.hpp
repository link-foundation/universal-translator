// Common library operations for C++.
#pragma once

#include <algorithm>
#include <cstdint>
#include <deque>
#include <fcntl.h>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <sys/stat.h>
#include <unistd.h>
#include <variant>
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

using UtScalar = std::variant<int, double, bool, std::string>;
using UtMap = std::shared_ptr<std::map<std::string, UtScalar>>;
using UtSequence = std::shared_ptr<std::deque<UtScalar>>;

// Convert string literals before variant overload resolution can choose bool.
inline UtScalar ut_scalar(const char *text) { return std::string(text); }
inline UtScalar ut_scalar(UtScalar item) { return item; }

inline UtMap map_create() { return std::make_shared<UtMap::element_type>(); }
template <typename T>
inline void map_set(const UtMap &map, const std::string &key, T value) {
    (*map)[key] = ut_scalar(value);
}
inline bool map_has(const UtMap &map, const std::string &key) { return map->count(key) != 0; }
inline int map_size(const UtMap &map) { return static_cast<int>(map->size()); }
inline std::vector<std::string> map_keys(const UtMap &map) {
    std::vector<std::string> keys;
    for (const auto &entry : *map) keys.push_back(entry.first);
    return keys;
}

inline UtSequence stack_create() { return std::make_shared<UtSequence::element_type>(); }
template <typename T>
inline void stack_push(const UtSequence &stack, T value) { stack->push_back(ut_scalar(value)); }
inline int stack_size(const UtSequence &stack) { return static_cast<int>(stack->size()); }

inline UtSequence queue_create() { return std::make_shared<UtSequence::element_type>(); }
template <typename T>
inline void queue_enqueue(const UtSequence &queue, T value) { queue->push_back(ut_scalar(value)); }
inline int queue_size(const UtSequence &queue) { return static_cast<int>(queue->size()); }

inline UtScalar ut_stack_pop(const UtSequence &stack) {
    auto item = stack->at(stack->size() - 1);
    stack->pop_back();
    return item;
}
inline UtScalar ut_queue_dequeue(const UtSequence &queue) {
    auto item = queue->at(0);
    queue->pop_front();
    return item;
}

inline int map_get(const UtMap &items, const std::string &key) {
    return std::get<int>(items->at(key));
}
inline std::string map_get_text(const UtMap &items, const std::string &key) {
    return std::get<std::string>(items->at(key));
}
inline bool map_get_boolean(const UtMap &items, const std::string &key) {
    return std::get<bool>(items->at(key));
}
inline double map_get_real(const UtMap &items, const std::string &key) {
    return std::get<double>(items->at(key));
}

inline int stack_pop(const UtSequence &items) {
    return std::get<int>(ut_stack_pop(items));
}
inline std::string stack_pop_text(const UtSequence &items) {
    return std::get<std::string>(ut_stack_pop(items));
}
inline bool stack_pop_boolean(const UtSequence &items) {
    return std::get<bool>(ut_stack_pop(items));
}
inline double stack_pop_real(const UtSequence &items) {
    return std::get<double>(ut_stack_pop(items));
}

inline int stack_peek(const UtSequence &items) {
    return std::get<int>(items->at(items->size() - 1));
}
inline std::string stack_peek_text(const UtSequence &items) {
    return std::get<std::string>(items->at(items->size() - 1));
}
inline bool stack_peek_boolean(const UtSequence &items) {
    return std::get<bool>(items->at(items->size() - 1));
}
inline double stack_peek_real(const UtSequence &items) {
    return std::get<double>(items->at(items->size() - 1));
}

inline int queue_dequeue(const UtSequence &items) {
    return std::get<int>(ut_queue_dequeue(items));
}
inline std::string queue_dequeue_text(const UtSequence &items) {
    return std::get<std::string>(ut_queue_dequeue(items));
}
inline bool queue_dequeue_boolean(const UtSequence &items) {
    return std::get<bool>(ut_queue_dequeue(items));
}
inline double queue_dequeue_real(const UtSequence &items) {
    return std::get<double>(ut_queue_dequeue(items));
}

inline int queue_peek(const UtSequence &items) {
    return std::get<int>(items->at(0));
}
inline std::string queue_peek_text(const UtSequence &items) {
    return std::get<std::string>(items->at(0));
}
inline bool queue_peek_boolean(const UtSequence &items) {
    return std::get<bool>(items->at(0));
}
inline double queue_peek_real(const UtSequence &items) {
    return std::get<double>(items->at(0));
}
