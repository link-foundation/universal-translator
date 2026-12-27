//! Common-library operations for Rust.
#![allow(dead_code)]

use std::collections::{BTreeMap, VecDeque};
use std::convert::TryFrom;
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, Read, Write};
pub use std::net::{TcpListener, TcpStream};
use std::thread::{self, JoinHandle};

pub fn print_line(text: &str) {
    println!("{text}");
}

pub fn write_text(text: &str) {
    print!("{text}");
}

pub fn write_integer(integer: i64) {
    print!("{integer}");
}

pub fn end_line() {
    println!();
}

// Cloned receivers share the same fields. A field update borrows the map
// after evaluating the value, which can itself read from this receiver.
pub type UtObject = std::rc::Rc<std::cell::RefCell<BTreeMap<String, i64>>>;

pub fn object_map_create() -> UtObject {
    UtObject::default()
}

pub fn object_map_set(receiver: &UtObject, key: &str, value: i64) {
    map_set(&mut receiver.borrow_mut(), key, value);
}

pub fn object_map_get(receiver: &UtObject, key: &str) -> i64 {
    map_get(&receiver.borrow(), key)
}

pub fn map_create<T>() -> BTreeMap<String, T> {
    BTreeMap::new()
}

pub fn map_set<T>(values: &mut BTreeMap<String, T>, key: &str, value: T) {
    values.insert(key.to_owned(), value);
}

pub fn map_get<T: Clone>(values: &BTreeMap<String, T>, key: &str) -> T {
    values.get(key).expect("Map key is absent").clone()
}

pub fn map_has<T>(values: &BTreeMap<String, T>, key: &str) -> bool {
    values.contains_key(key)
}

pub fn map_keys<T>(values: &BTreeMap<String, T>) -> Vec<String> {
    values.keys().cloned().collect()
}

pub fn map_size<T>(values: &BTreeMap<String, T>) -> i64 {
    values.len() as i64
}

pub fn stack_create<T>() -> Vec<T> {
    Vec::new()
}

pub fn stack_push<T>(values: &mut Vec<T>, value: T) {
    values.push(value);
}

pub fn stack_pop<T>(values: &mut Vec<T>) -> T {
    values.pop().expect("Stack is empty")
}

pub fn stack_peek<T: Clone>(values: &[T]) -> T {
    values.last().expect("Stack is empty").clone()
}

pub fn stack_size<T>(values: &[T]) -> i64 {
    values.len() as i64
}

pub fn queue_create<T>() -> VecDeque<T> {
    VecDeque::new()
}

pub fn queue_enqueue<T>(values: &mut VecDeque<T>, value: T) {
    values.push_back(value);
}

pub fn queue_dequeue<T>(values: &mut VecDeque<T>) -> T {
    values.pop_front().expect("Queue is empty")
}

pub fn queue_peek<T: Clone>(values: &VecDeque<T>) -> T {
    values.front().expect("Queue is empty").clone()
}

pub fn queue_size<T>(values: &VecDeque<T>) -> i64 {
    values.len() as i64
}

pub fn read_character() -> String {
    let mut input = io::stdin().lock();
    let mut bytes = [0; 4];
    if input.read(&mut bytes[..1]).expect("Read standard input") == 0 {
        return String::new();
    }
    let width = match bytes[0] {
        0..=127 => 1,
        128..=223 => 2,
        224..=239 => 3,
        _ => 4,
    };
    input
        .read_exact(&mut bytes[1..width])
        .expect("Read UTF-8 character");
    std::str::from_utf8(&bytes[..width])
        .expect("Decode UTF-8 character")
        .to_owned()
}

pub fn read_line() -> String {
    let mut line = String::new();
    io::stdin()
        .read_line(&mut line)
        .expect("Read standard input");
    if line.ends_with('\n') {
        line.pop();
        if line.ends_with('\r') {
            line.pop();
        }
    }
    line
}

pub fn read_file(path: &str) -> String {
    fs::read_to_string(path).expect("Read UTF-8 file")
}

pub fn read_file_lines(path: &str) -> Vec<String> {
    let file = File::open(path).expect("Open UTF-8 file");
    BufReader::new(file)
        .lines()
        .collect::<io::Result<_>>()
        .expect("Read UTF-8 lines")
}

pub fn write_file(path: &str, contents: &str) {
    fs::write(path, contents).expect("Write UTF-8 file");
}

pub fn append_file(path: &str, contents: &str) {
    fs::OpenOptions::new()
        .append(true)
        .create(true)
        .open(path)
        .expect("Open UTF-8 file for append")
        .write_all(contents.as_bytes())
        .expect("Append UTF-8 text");
}

pub fn is_file(path: &str) -> bool {
    std::path::Path::new(path).is_file()
}

pub fn is_directory(path: &str) -> bool {
    std::path::Path::new(path).is_dir()
}

pub fn is_symlink(path: &str) -> bool {
    fs::symlink_metadata(path).is_ok_and(|info| info.file_type().is_symlink())
}

pub fn list_directory(path: &str) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(path)
        .expect("Read directory")
        .map(|entry| {
            entry
                .expect("Read entry")
                .file_name()
                .into_string()
                .expect("UTF-8 name")
        })
        .collect();
    names.sort_unstable();
    names
}

pub fn real_path(path: &str) -> String {
    fs::canonicalize(path)
        .expect("Resolve path")
        .into_os_string()
        .into_string()
        .expect("UTF-8 path")
}

pub fn file_size(path: &str) -> i64 {
    i64::try_from(fs::metadata(path).expect("Get file size").len()).expect("File size exceeds i64")
}

pub fn make_directory(path: &str) {
    match fs::create_dir(path) {
        Ok(()) => (),
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists && is_directory(path) => (),
        Err(error) => panic!("Create directory: {}", error),
    }
}

pub fn remove_file(path: &str) {
    fs::remove_file(path).expect("Remove file");
}

pub fn remove_directory(path: &str) {
    fs::remove_dir(path).expect("Remove directory");
}

pub fn rename_path(path: &str, destination: &str) {
    fs::rename(path, destination).expect("Rename path");
}

pub fn try_truncate_file(path: &str, size: i64) -> bool {
    let Ok(size) = u64::try_from(size) else {
        return false;
    };
    let Ok(file) = fs::OpenOptions::new().write(true).open(path) else {
        return false;
    };
    let Ok(info) = file.metadata() else {
        return false;
    };
    info.is_file() && size < info.len() && file.set_len(size).is_ok()
}

pub fn read_file_bytes(path: &str) -> Vec<i64> {
    fs::read(path)
        .expect("Read file bytes")
        .into_iter()
        .map(i64::from)
        .collect()
}

pub fn write_file_bytes(path: &str, contents: &[i64]) {
    let bytes: Vec<u8> = contents
        .iter()
        .map(|&byte| u8::try_from(byte).expect("File byte values must be integers from 0 to 255"))
        .collect();
    fs::write(path, bytes).expect("Write file bytes");
}

pub fn process_arguments(include_program: bool) -> Vec<String> {
    std::env::args()
        .skip(usize::from(!include_program))
        .collect()
}

pub type ThreadHandle = JoinHandle<i64>;

pub fn thread_start(worker: fn() -> i64) -> ThreadHandle {
    thread::spawn(worker)
}

pub fn thread_join(handle: ThreadHandle) -> i64 {
    match handle.join() {
        Ok(result) => result,
        // Rattle cannot unwind. Its join error is uninhabited.
        #[cfg(not(panic = "unwind"))]
        Err(_) => unreachable!(),
        #[cfg(panic = "unwind")]
        Err(error) => std::panic::resume_unwind(error),
    }
}

pub fn tcp_listen(host: &str, port: i64) -> TcpListener {
    TcpListener::bind((host, u16::try_from(port).expect("Invalid TCP port")))
        .expect("Could not bind the TCP listener")
}

pub fn tcp_local_port(listener: &TcpListener) -> i64 {
    i64::from(
        listener
            .local_addr()
            .expect("Could not read the local address")
            .port(),
    )
}

pub fn tcp_connect(host: &str, port: i64) -> TcpStream {
    TcpStream::connect((host, u16::try_from(port).expect("Invalid TCP port")))
        .expect("Could not connect the TCP socket")
}

pub fn tcp_accept(listener: &TcpListener) -> TcpStream {
    listener
        .accept()
        .expect("Could not accept a TCP connection")
        .0
}

pub fn tcp_send(mut stream: &TcpStream, text: &str) {
    stream
        .write_all(text.as_bytes())
        .expect("Could not send TCP data");
}

pub fn tcp_receive(stream: &TcpStream, byte_count: i64) -> String {
    let count = usize::try_from(byte_count).expect("TCP receive requires a nonnegative byte count");
    let mut data = Vec::new();
    stream
        .take(u64::try_from(count).expect("TCP receive byte count out of range"))
        .read_to_end(&mut data)
        .expect("Could not read TCP data");
    assert_eq!(
        data.len(),
        count,
        "Socket closed before receiving the requested bytes"
    );
    String::from_utf8(data).expect("TCP data is not valid UTF-8")
}

pub fn tcp_close(socket_handle: impl Into<SocketHandle>) {
    drop(socket_handle.into());
}

pub enum SocketHandle {
    Listener(TcpListener),
    Stream(TcpStream),
}

impl From<TcpListener> for SocketHandle {
    fn from(listener: TcpListener) -> Self {
        Self::Listener(listener)
    }
}

impl From<TcpStream> for SocketHandle {
    fn from(stream: TcpStream) -> Self {
        Self::Stream(stream)
    }
}
