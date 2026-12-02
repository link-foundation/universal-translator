//! Output and collection operations of the common library for Rust.
#![allow(dead_code)]

use std::collections::{BTreeMap, VecDeque};
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader};

pub fn print_line(text: &str) {
    print!("{text}\n");
}

pub fn write_text(text: &str) {
    print!("{text}");
}

pub fn write_integer(integer: i64) {
    print!("{integer}");
}

pub fn end_line() {
    print!("\n");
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

pub fn process_arguments(include_program: bool) -> Vec<String> {
    std::env::args()
        .skip(usize::from(!include_program))
        .collect()
}
