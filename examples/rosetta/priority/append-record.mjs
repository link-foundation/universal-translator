// Set the expected file independently of the programs that assemble its fields.
const last =
  'xyz:x:1003:1000:X Yz,Room 1003,(234)555-8913,(234)555-0033,xyz@rosettacode.org:/home/xyz:/bin/bash';
const passwd = [
  'jsmith:x:1001:1000:Joe Smith,Room 1007,(234)555-8917,(234)555-0077,jsmith@rosettacode.org:/home/jsmith:/bin/bash',
  'jdoe:x:1002:1000:Jane Doe,Room 1004,(234)555-8914,(234)555-0044,jdoe@rosettacode.org:/home/jdoe:/bin/bash',
  last,
  '',
].join('\n');

export const appendRecord = {
  pageid: 7796,
  revision: 420350,
  source: `import { writeFile, appendFile, readFileLines } from './common-library.mjs';

function account(login, uid, gid, name, office, extension, phone) {
  const gecos = \`\${name},\${office},\${extension},\${phone},\${login}@rosettacode.org\`;
  return \`\${login}:x:\${uid}:\${gid}:\${gecos}:/home/\${login}:/bin/bash\\n\`;
}

const first = account("jsmith", 1001, 1000, "Joe Smith", "Room 1007", "(234)555-8917", "(234)555-0077");
const second = account("jdoe", 1002, 1000, "Jane Doe", "Room 1004", "(234)555-8914", "(234)555-0044");
writeFile("passwd", first + second);
appendFile("passwd", account("xyz", 1003, 1000, "X Yz", "Room 1003", "(234)555-8913", "(234)555-0033"));
const records = readFileLines("passwd");
console.log("Appended record: " + records[records.length - 1]);
`,
  sources: {
    sql: `WITH RECURSIVE ut_stream(ut_pc, ut_row, t_eol, i_groupid, t_login, v_rows) AS (
  VALUES (0, NULL, NULL, NULL, NULL, NULL)
  UNION ALL SELECT 1, NULL, char(10), i_groupid, t_login, v_rows FROM ut_stream WHERE ut_pc = 0
  UNION ALL SELECT 2, NULL, t_eol, 1000, t_login, v_rows FROM ut_stream WHERE ut_pc = 1
  UNION ALL SELECT 3, NULL, t_eol, i_groupid, 'xyz', v_rows FROM ut_stream WHERE ut_pc = 2
  UNION ALL SELECT 4, ut_write(ut_write_file('passwd', ut_join('jsmith:x:1001:', i_groupid, ':Joe Smith,Room 1007,(234)555-8917,(234)555-0077,jsmith@rosettacode.org:/home/jsmith:/bin/bash', t_eol, 'jdoe:x:1002:', i_groupid, ':Jane Doe,Room 1004,(234)555-8914,(234)555-0044,jdoe@rosettacode.org:/home/jdoe:/bin/bash', t_eol))), t_eol, i_groupid, t_login, v_rows FROM ut_stream WHERE ut_pc = 3
  UNION ALL SELECT 5, ut_write(ut_append_file('passwd', ut_join(t_login, ':x:1003:', i_groupid, ':X Yz,Room 1003,(234)555-8913,(234)555-0033,', t_login, '@rosettacode.org:/home/', t_login, ':/bin/bash', t_eol))), t_eol, i_groupid, t_login, v_rows FROM ut_stream WHERE ut_pc = 4
  UNION ALL SELECT 6, NULL, t_eol, i_groupid, t_login, ut_read_file_lines('passwd') FROM ut_stream WHERE ut_pc = 5
  UNION ALL SELECT 7, ut_emit(ut_join('Appended record: ', json_extract(v_rows, printf('$[%d]', (json_array_length(v_rows) - 1))))), t_eol, i_groupid, t_login, v_rows FROM ut_stream WHERE ut_pc = 6
) SELECT ut_row FROM ut_stream WHERE ut_row IS NOT NULL;
`,
    fortran: `program main
    use common_library
    implicit none
    character(len=:), allocatable :: first, second, extra
    type(ut_key), allocatable, dimension(:) :: rows

    first = entry('jsmith', '1001', 'Joe Smith', 'Room 1007', '(234)555-8917', '(234)555-0077')
    second = entry('jdoe', '1002', 'Jane Doe', 'Room 1004', '(234)555-8914', '(234)555-0044')
    call write_file('passwd', first // second)
    extra = entry('xyz', '1003', 'X Yz', 'Room 1003', '(234)555-8913', '(234)555-0033')
    call append_file('passwd', extra)
    rows = read_file_lines('passwd')
    print '(*(g0))', 'Appended record: ', ut_map_key_text(rows(size(rows, kind=8)))
contains
    function entry(login, uid, full, room, office, home) result(record)
        character(len=*), intent(in) :: login, uid, full, room, office, home
        character(len=:), allocatable :: record, details
        details = full // ',' // room // ',' // office // ',' // home // ',' // login // '@rosettacode.org'
        record = login // ':x:' // uid // ':1000:' // details // ':/home/' // login // ':/bin/bash' // new_line('a')
    end function entry
end program main
`,
    python: `from common_library import write_file, append_file, read_file_lines

def row(user, uid, details):
    return f"{user}:x:{uid}:1000:{details},{user}@rosettacode.org:/home/{user}:/bin/bash\\n"

initial = row("jsmith", 1001, "Joe Smith,Room 1007,(234)555-8917,(234)555-0077")
initial += row("jdoe", 1002, "Jane Doe,Room 1004,(234)555-8914,(234)555-0044")
write_file("passwd", initial)
new_user = row("xyz", 1003, "X Yz,Room 1003,(234)555-8913,(234)555-0033")
append_file("passwd", new_user)
lines = read_file_lines("passwd")
print("Appended record: " + lines[len(lines) - 1])
`,
    go: `package main

import "fmt"

func entry(login string, uid int, name string, room int, ext string, home string) string {
    contact := fmt.Sprintf("%s,Room %d,%s,%s,%s@rosettacode.org", name, room, ext, home, login)
    return fmt.Sprintf("%s:x:%d:1000:%s:/home/%s:/bin/bash\\n", login, uid, contact, login)
}

func main() {
    a := entry("jsmith", 1001, "Joe Smith", 1007, "(234)555-8917", "(234)555-0077")
    b := entry("jdoe", 1002, "Jane Doe", 1004, "(234)555-8914", "(234)555-0044")
    utWriteFile("passwd", a + b)
    c := entry("xyz", 1003, "X Yz", 1003, "(234)555-8913", "(234)555-0033")
    utAppendFile("passwd", c)
    rows := utReadFileLines("passwd")
    fmt.Println("Appended record: " + rows[len(rows) - 1])
}
`,
    rust: `mod common_library;
use common_library::{write_file, append_file, read_file_lines};

fn record(user: &str, uid: i64, gid: i64, gecos: &str) -> String {
    format!("{}:x:{}:{}:{}:/home/{}:/bin/bash\\n", user, uid, gid, gecos, user)
}

fn main() {
    let joe = record("jsmith", 1001, 1000, "Joe Smith,Room 1007,(234)555-8917,(234)555-0077,jsmith@rosettacode.org");
    let jane = record("jdoe", 1002, 1000, "Jane Doe,Room 1004,(234)555-8914,(234)555-0044,jdoe@rosettacode.org");
    write_file("passwd", &format!("{}{}", joe, jane));
    let extra = record("xyz", 1003, 1000, "X Yz,Room 1003,(234)555-8913,(234)555-0033,xyz@rosettacode.org");
    append_file("passwd", &extra);
    let rows = read_file_lines("passwd");
    println!("Appended record: {}", rows[rows.len() - 1]);
}
`,
  },
  runs: [{}, { passwd: 'obsolete entry\n' }].map((files) => ({
    files,
    written: { passwd },
    stdout: `Appended record: ${last}\n`,
  })),
};
