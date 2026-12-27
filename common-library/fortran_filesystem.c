/* Export the shared, header-only POSIX operations for ISO_C_BINDING. */
#include "common_library.h"

int ut_fortran_is_file(const char *path) {
    return is_file(path);
}

int ut_fortran_is_directory(const char *path) {
    return is_directory(path);
}

int ut_fortran_is_symlink(const char *path) {
    return is_symlink(path);
}

void ut_fortran_make_directory(const char *path) {
    make_directory(path);
}

void ut_fortran_remove_file(const char *path) {
    remove_file(path);
}

void ut_fortran_remove_directory(const char *path) {
    remove_directory(path);
}

void ut_fortran_rename_path(const char *path, const char *destination) {
    rename_path(path, destination);
}

int ut_fortran_try_truncate_file(const char *path, long long length) {
    return try_truncate_file(path, length);
}

long long ut_fortran_file_size(const char *path) {
    return file_size(path);
}

const char * ut_fortran_real_path(const char *path) {
    return real_path(path);
}

ut_file_lines ut_fortran_list_directory(const char *path, int *count) {
    ut_file_lines names = list_directory(path);
    *count = ut_file_length(names);
    return names;
}
