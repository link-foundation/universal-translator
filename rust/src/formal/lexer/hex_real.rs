//! Parse Go hexadecimal floating constants. Round once at the final
//! exponent, including subnormals. Keep only the leading bits and a flag
//! for nonzero digits below the rounding bit.
fn digits(source: &[char], hex: bool, prefix: bool) -> Option<usize> {
    let mut previous = prefix;
    let mut len = 0;
    for &ch in source {
        if ch.is_ascii_digit() || (hex && ch.is_ascii_hexdigit()) {
            previous = true;
        } else if ch == '_' && previous {
            previous = false;
        } else if ch == '_' {
            return None;
        } else {
            break;
        }
        len += 1;
    }
    (len == 0 || previous).then_some(len)
}

fn binary64(whole: &[char], fraction: &[char], exponent: i64) -> Option<f64> {
    let mut leading = 0_u64;
    let mut width = 0_i64;
    let mut sticky = false;
    for digit in whole.iter().chain(fraction).filter(|&&c| c != '_') {
        let n = u64::from(digit.to_digit(16)?);
        if width == 0 && n == 0 {
            continue;
        }
        if width < 54 {
            leading = (leading << 4) | n;
            width = i64::from(64 - leading.leading_zeros());
        } else {
            sticky |= n != 0;
            width += 4;
        }
    }
    let places = fraction.iter().filter(|&&c| c != '_').count() as i64;
    let high = exponent.saturating_add(width - 1 - 4 * places);
    if width == 0 || high < -1075 {
        return Some(0.0);
    }
    if high > 1023 {
        return None;
    }
    let keep = (high + 1075).min(53) as u32;
    let size = 64 - leading.leading_zeros();
    let mut mantissa = if size <= keep {
        leading << (keep - size)
    } else {
        let shift = size - keep;
        let mut top = leading >> shift;
        let midpoint = 1 << (shift - 1);
        let rest = leading & ((1 << shift) - 1);
        if rest > midpoint || (rest == midpoint && (sticky || top % 2 == 1)) {
            top += 1;
        }
        top
    };
    // A normal mantissa includes the implicit bit. Adding it also handles
    // a carry into the next exponent, including the first normal value.
    mantissa += ((high + 1022).max(0) as u64) << 52;
    let value = f64::from_bits(mantissa);
    value.is_finite().then_some(value)
}

// Called after the 0x prefix. None also covers an ordinary based integer,
// which the caller handles with its original exact integer checks.
pub(super) fn go_hex_real(source: &[char]) -> Option<(usize, f64)> {
    let whole = digits(source, true, true)?;
    let mut pos = whole;
    let mut fraction = &source[..0];
    if source.get(pos) == Some(&'.') {
        pos += 1;
        let len = digits(&source[pos..], true, false)?;
        fraction = &source[pos..pos + len];
        pos += len;
    }
    if (whole == 0 && fraction.is_empty()) || !matches!(source.get(pos), Some('p' | 'P')) {
        return None;
    }
    pos += 1;
    let negative = source.get(pos) == Some(&'-');
    pos += usize::from(matches!(source.get(pos), Some('+' | '-')));
    let count = digits(&source[pos..], false, false)?;
    if count == 0 {
        return None;
    }
    let exponent = source[pos..pos + count]
        .iter()
        .filter(|&&c| c != '_')
        .fold(0_i64, |n, &c| {
            n.saturating_mul(10)
                .saturating_add(i64::from(c as u8 - b'0'))
        });
    let signed = if negative { -exponent } else { exponent };
    Some((pos + count, binary64(&source[..whole], fraction, signed)?))
}
