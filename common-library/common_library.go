// Stream and file operations of the common library for Go.
package main

import (
	"bufio"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"sort"
	"strconv"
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

type utMap map[string]interface{}
type utSequence []interface{}

func utMapCreate() utMap                                  { return make(utMap) }
func utMapSet(items utMap, key string, value interface{}) { items[key] = value }
func utMapHas(items utMap, key string) bool               { _, ok := items[key]; return ok }
func utMapSize(items utMap) int                           { return len(items) }
func utMapItem(items utMap, key string) interface{} {
	value, ok := items[key]
	if !ok {
		panic("missing map key")
	}
	return value
}
func utMapKeys(items utMap) []string {
	keys := make([]string, 0, len(items))
	for key := range items {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}

func utStackCreate() *utSequence                       { return new(utSequence) }
func utStackPush(items *utSequence, value interface{}) { *items = append(*items, value) }
func utStackSize(items *utSequence) int                { return len(*items) }
func utStackRemove(items *utSequence) interface{} {
	last := len(*items) - 1
	value := (*items)[last]
	(*items)[last] = nil
	*items = (*items)[:last]
	return value
}

func utQueueCreate() *utSequence                          { return new(utSequence) }
func utQueueEnqueue(items *utSequence, value interface{}) { *items = append(*items, value) }
func utQueueSize(items *utSequence) int                   { return len(*items) }
func utQueueRemove(items *utSequence) interface{} {
	value := (*items)[0]
	(*items)[0] = nil
	*items = (*items)[1:]
	return value
}

func utMapGet(items utMap, key string) int         { return utMapItem(items, key).(int) }
func utMapGetText(items utMap, key string) string  { return utMapItem(items, key).(string) }
func utMapGetBoolean(items utMap, key string) bool { return utMapItem(items, key).(bool) }
func utMapGetReal(items utMap, key string) float64 { return utMapItem(items, key).(float64) }

func utStackPop(items *utSequence) int         { return utStackRemove(items).(int) }
func utStackPopText(items *utSequence) string  { return utStackRemove(items).(string) }
func utStackPopBoolean(items *utSequence) bool { return utStackRemove(items).(bool) }
func utStackPopReal(items *utSequence) float64 { return utStackRemove(items).(float64) }

func utStackPeek(items *utSequence) int         { return (*items)[len(*items)-1].(int) }
func utStackPeekText(items *utSequence) string  { return (*items)[len(*items)-1].(string) }
func utStackPeekBoolean(items *utSequence) bool { return (*items)[len(*items)-1].(bool) }
func utStackPeekReal(items *utSequence) float64 { return (*items)[len(*items)-1].(float64) }

func utQueueDequeue(items *utSequence) int         { return utQueueRemove(items).(int) }
func utQueueDequeueText(items *utSequence) string  { return utQueueRemove(items).(string) }
func utQueueDequeueBoolean(items *utSequence) bool { return utQueueRemove(items).(bool) }
func utQueueDequeueReal(items *utSequence) float64 { return utQueueRemove(items).(float64) }

func utQueuePeek(items *utSequence) int         { return (*items)[0].(int) }
func utQueuePeekText(items *utSequence) string  { return (*items)[0].(string) }
func utQueuePeekBoolean(items *utSequence) bool { return (*items)[0].(bool) }
func utQueuePeekReal(items *utSequence) float64 { return (*items)[0].(float64) }

// Buffer one result so workers can finish before the caller joins them.
type utThreadResult struct {
	value   int
	failure any
}
type UtThreadHandle <-chan utThreadResult

func utThreadStart(work func() int) UtThreadHandle {
	done := make(chan utThreadResult, 1)
	go func() {
		var result utThreadResult
		defer func() {
			result.failure = recover()
			done <- result
			close(done)
		}()
		result.value = work()
	}()
	return done
}

func utThreadJoin(handle UtThreadHandle) int {
	result, ok := <-handle
	if !ok {
		panic("Thread already joined")
	}
	if result.failure != nil {
		panic(result.failure)
	}
	return result.value
}

type UtTcpListener net.Listener
type UtTcpStream net.Conn

func utTcpListen(host string, port int) UtTcpListener {
	listener, err := net.Listen("tcp", net.JoinHostPort(host, strconv.Itoa(port)))
	if err != nil {
		panic(err)
	}
	return listener
}

func utTcpLocalPort(listener UtTcpListener) int {
	return listener.Addr().(*net.TCPAddr).Port
}

func utTcpConnect(host string, port int) UtTcpStream {
	stream, err := net.Dial("tcp", net.JoinHostPort(host, strconv.Itoa(port)))
	if err != nil {
		panic(err)
	}
	return stream
}

func utTcpAccept(listener UtTcpListener) UtTcpStream {
	stream, err := listener.Accept()
	if err != nil {
		panic(err)
	}
	return stream
}

func utTcpSend(stream UtTcpStream, text string) {
	if _, err := io.WriteString(stream, text); err != nil {
		panic(err)
	}
}

func utTcpReceive(stream UtTcpStream, count int) string {
	data := make([]byte, count)
	if _, err := io.ReadFull(stream, data); err != nil {
		panic(err)
	}
	if !utf8.Valid(data) {
		panic("Invalid UTF-8")
	}
	return string(data)
}

func utTcpClose(socket io.Closer) {
	if err := socket.Close(); err != nil {
		panic(err)
	}
}
