// binaryFixture supplies the JS import, Python import and Rust mod/use.
// The Go runner compiles the program together with common_library.go.
// Neither file operation has a local implementation in these examples.
export const includeFile = {
  pageid: 7194,
  revision: 417383,
  runs: [[], [0, 10, 13, 26, 128, 255], [...Buffer.from('💡 hello')]].map(
    (bytes) => {
      const file = { base64: Buffer.from(bytes).toString('base64') };
      return {
        files: { 'message.bin': file },
        written: { 'copy.bin': file },
        stdout: '',
      };
    }
  ),
  javascript: `const message = readFileBytes("message.bin");
writeFileBytes("copy.bin", message);`,
  python: `contents = read_file_bytes("message.bin")
write_file_bytes("copy.bin", contents)`,
  rust: `fn main() {
    let source = read_file_bytes("message.bin");
    write_file_bytes("copy.bin", &source);
}`,
  go: `func main() {
    original := utReadFileBytes("message.bin")
    utWriteFileBytes("copy.bin", original)
}`,
};
