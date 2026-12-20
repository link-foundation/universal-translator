// Stream and file operations of the common library for Go.
package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

func printLine(text string) {
	fmt.Print(text, "\n")
}

func writeText(text string) {
	fmt.Print(text)
}

func writeInteger(integer int) {
	fmt.Print(integer)
}

func endLine() {
	fmt.Print("\n")
}

// Keep the same buffered reader for successive calls, including a final
// unterminated line. A CR is data unless it immediately precedes LF.
var utInput = bufio.NewReader(os.Stdin)

func utReadCharacter() string {
	value, _, err := utInput.ReadRune()
	if err == io.EOF {
		return ""
	}
	if err != nil {
		panic(err)
	}
	return string(value)
}

func utReadLine() string {
	line, err := utInput.ReadString('\n')
	if err != nil && err != io.EOF {
		panic(err)
	}
	if strings.HasSuffix(line, "\n") {
		return strings.TrimSuffix(line[:len(line)-1], "\r")
	}
	return line
}

func utFileContents(path string) []byte {
	data, err := os.ReadFile(path)
	if err != nil {
		panic(err)
	}
	return data
}

func utReadFile(path string) string {
	return string(utFileContents(path))
}

// Only discard CR when it is immediately followed by LF. The final split
// segment has no terminator, so a bare final CR belongs to the last line.
func utReadFileLines(path string) []string {
	lines := strings.Split(utReadFile(path), "\n")
	last := len(lines) - 1
	for i := 0; i < last; i++ {
		lines[i] = strings.TrimSuffix(lines[i], "\r")
	}
	if lines[last] == "" {
		return lines[:last]
	}
	return lines
}

func utIsFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Mode().IsRegular()
}

func utIsDirectory(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

func utIsSymlink(path string) bool {
	info, err := os.Lstat(path)
	return err == nil && info.Mode()&os.ModeSymlink != 0
}

func utListDirectory(path string) []string {
	entries, err := os.ReadDir(path)
	if err != nil {
		panic(err)
	}
	names := make([]string, len(entries))
	for i, entry := range entries {
		names[i] = entry.Name()
		if !utf8.ValidString(names[i]) {
			panic("Expected a UTF-8 name")
		}
	}
	return names
}

func utRealPath(path string) string {
	target, err := filepath.EvalSymlinks(path)
	if err != nil {
		panic(err)
	}
	absolute, err := filepath.Abs(target)
	if err != nil {
		panic(err)
	}
	if !utf8.ValidString(absolute) {
		panic("Expected a UTF-8 path")
	}
	return absolute
}

func utFileSize(path string) int {
	info, err := os.Stat(path)
	if err != nil {
		panic(err)
	}
	if int64(int(info.Size())) != info.Size() {
		panic("File size exceeds int")
	}
	return int(info.Size())
}

func utMakeDirectory(path string) {
	if err := os.Mkdir(path, 0777); err != nil && !(os.IsExist(err) && utIsDirectory(path)) {
		panic(err)
	}
}

func utRemoveEntry(path string, directory bool) {
	info, err := os.Lstat(path)
	if err != nil {
		panic(err)
	}
	if info.IsDir() != directory {
		panic("Unexpected entry type")
	}
	if err := os.Remove(path); err != nil {
		panic(err)
	}
}

func utRemoveFile(path string) {
	utRemoveEntry(path, false)
}

func utRemoveDirectory(path string) {
	utRemoveEntry(path, true)
}

func utRenamePath(path string, destination string) {
	if err := os.Rename(path, destination); err != nil {
		panic(err)
	}
}

func utTryTruncateFile(path string, size int) bool {
	if size < 0 {
		return false
	}
	file, err := os.OpenFile(path, os.O_WRONLY, 0)
	if err != nil {
		return false
	}
	info, err := file.Stat()
	ok := err == nil && info.Mode().IsRegular() && int64(size) < info.Size() && file.Truncate(int64(size)) == nil
	return file.Close() == nil && ok
}

func utReadFileBytes(path string) []int {
	data := utFileContents(path)
	values := make([]int, len(data))
	for index, value := range data {
		values[index] = int(value)
	}
	return values
}

func utWriteFile(path string, text string) {
	utWriteContents(path, []byte(text))
}

func utAppendFile(path string, text string) {
	file, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0666)
	if err != nil {
		panic(err)
	}
	_, writeErr := file.WriteString(text)
	closeErr := file.Close()
	if writeErr != nil {
		panic(writeErr)
	}
	if closeErr != nil {
		panic(closeErr)
	}
}

func utWriteFileBytes(path string, values []int) {
	data := make([]byte, len(values))
	for index, value := range values {
		if value < 0 || value > 255 {
			panic("not a byte")
		}
		data[index] = byte(value)
	}
	utWriteContents(path, data)
}

func utWriteContents(path string, data []byte) {
	if err := os.WriteFile(path, data, 0666); err != nil {
		panic(err)
	}
}
