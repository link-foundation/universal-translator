/// Zig hex escapes are bytes, so their UTF-8 validity is determined together.
pub(in crate::formal) fn zig_text(mut raw: &str) -> Option<String> {
    let mut bytes = Vec::with_capacity(raw.len());
    while let Some((literal, escape)) = raw.split_once('\\') {
        bytes.extend(literal.as_bytes());
        let (kind, remainder) = escape.split_at_checked(1)?;
        raw = match kind {
            "x" => {
                let (hex, rest) = remainder.split_at_checked(2)?;
                if !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
                    return None;
                }
                bytes.push(u8::from_str_radix(hex, 16).ok()?);
                rest
            }
            "u" => {
                let (hex, rest) = remainder.strip_prefix('{')?.split_once('}')?;
                if !hex.bytes().all(|byte| byte.is_ascii_hexdigit()) {
                    return None;
                }
                let scalar = char::from_u32(u32::from_str_radix(hex, 16).ok()?)?;
                bytes.extend(scalar.encode_utf8(&mut [0; 4]).as_bytes());
                rest
            }
            "n" | "r" | "t" | "\\" | "\"" | "'" => {
                bytes.push(match kind {
                    "n" => b'\n',
                    "r" => b'\r',
                    "t" => b'\t',
                    _ => kind.as_bytes()[0],
                });
                remainder
            }
            _ => return None,
        };
    }
    bytes.extend(raw.as_bytes());
    String::from_utf8(bytes).ok()
}
