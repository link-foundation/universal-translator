/* cc -std=c11 machine-filesystem.c -pthread -lm -o machine-filesystem
 * Run the executable in a writable scratch directory. */
#include "../../common-library/machine_host_io.c"
#include <assert.h>
#include <sys/wait.h>

#define literal(s) ut_host_text_value((s), sizeof(s) - 1)

int main(void) {
    char scratch[] = "machine-filesystem-XXXXXX";
    assert(mkdtemp(scratch));
    assert(chdir(scratch) == 0);
    value dir = literal("sample");
    value path = literal("sample/b");
    value link = literal("sample/a");
    value renamed = literal("sample/c");
    assert(ut_host_make_directory(dir) == 0);
    assert(ut_host_is_directory(dir) == 1);
    assert(ut_host_list_directory(dir)[-1] == 0);
    assert(ut_host_append_file(path, literal("a")) == 0);
    assert(ut_host_append_file(path, literal("\0b")) == 0);
    assert(ut_host_file_size(path) == 3);
    assert(ut_host_read_file(path) == literal("a\0b"));
    assert(ut_host_is_file(path) == 1 && ut_host_is_symlink(path) == 0);
    assert(symlink("b", "sample/a") == 0);
    assert(ut_host_is_symlink(link) == 1 && ut_host_is_file(link) == 1);
    assert(ut_host_real_path(link) == ut_host_real_path(path));
    value *entries = ut_host_list_directory(dir);
    assert(entries[-1] == 2 && entries[0] == literal("a") && entries[1] == literal("b"));
    assert(ut_host_try_truncate_file(path, -1) == 0);
    assert(ut_host_try_truncate_file(path, 4) == 0);
    assert(ut_host_try_truncate_file(path, 1) == 1);
    assert(ut_host_read_file(path) == literal("a"));
    assert(ut_host_rename_path(path, renamed) == 0);
    assert(ut_host_is_file(path) == 0 && ut_host_is_file(renamed) == 1);
    assert(ut_host_remove_file(link) == 0);
    assert(ut_host_remove_file(renamed) == 0);
    assert(ut_host_remove_directory(dir) == 0);
    assert(ut_host_try_truncate_file(path, 0) == 0);

    /* Listing a missing directory must fail, even for an empty loop. */
    pid_t child = fork();
    assert(child >= 0);
    if (child == 0) {
        ut_host_list_directory(dir);
        _exit(EXIT_SUCCESS);
    }
    int status;
    assert(waitpid(child, &status, 0) == child);
    assert(WIFEXITED(status) && WEXITSTATUS(status) == EXIT_FAILURE);
    assert(chdir("..") == 0);
    assert(rmdir(scratch) == 0);
    return 0;
}
