// Stream and file operations of the common library for Go.
package main

import (
	"bufio"
	"fmt"
	"io"
	"os"
	"strings"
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
