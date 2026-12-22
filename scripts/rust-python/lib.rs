// One instance per translation. The host writes UTF-8 into the buffer,
// then reads the returned UTF-8 in the same memory before dropping it.
#[path = "../../rust/src/rust_python.rs"]
mod rust_python;
use std::cell::RefCell;

thread_local! {
    static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[unsafe(no_mangle)]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    BUFFER.with_borrow_mut(|bytes| {
        bytes.resize(len, 0);
        bytes.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn translate() -> *const u8 {
    BUFFER.with_borrow_mut(|bytes| {
        let source = std::str::from_utf8(bytes).unwrap();
        *bytes = rust_python::translate(source)
            .unwrap_or_default()
            .into_bytes();
        bytes.as_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn length() -> usize {
    BUFFER.with_borrow(Vec::len)
}

#[test]
fn translate_module() {
    let source = include_str!("../../dev/log/issues/56/pulls/68/main.rs");
    let program = rust_python::translate(source).unwrap();
    assert!(program.contains("from link_cli import LinkStorage"));
    assert!(program.contains("nonlocal seed"));
}
