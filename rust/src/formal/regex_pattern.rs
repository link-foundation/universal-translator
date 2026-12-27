//! Only one repeated atom is portable to the character-range matcher.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct RegexPattern {
    pub(super) javascript: String,
    pub(super) elixir: String,
    pub(super) ranges: Vec<(u32, u32)>,
    pub(super) min: u32,
    pub(super) max: Option<u32>,
    pub(super) start: bool,
    pub(super) end: bool,
}

fn character_ranges(chars: &str) -> Option<Vec<(u32, u32)>> {
    if chars.is_empty() || chars.starts_with('^') || chars.contains('[') {
        return None;
    }
    let mut ranges = Vec::new();
    let mut bytes = chars.bytes().peekable();
    while let Some(lo) = bytes.next() {
        let hi = if bytes.len() >= 2 && bytes.next_if_eq(&b'-').is_some() {
            bytes.next()?
        } else {
            lo
        };
        if hi < lo {
            return None;
        }
        ranges.push((u32::from(lo), u32::from(hi)));
    }
    // Keep large classes from creating arbitrarily deep chains of comparisons.
    if ranges.len() > 32 {
        ranges.sort_unstable();
        ranges.dedup_by(|next, previous| {
            if next.0 > previous.1 + 1 {
                return false;
            }
            previous.1 = previous.1.max(next.1);
            true
        });
    }
    Some(ranges)
}

// PCRE limits repetition counts to 65535.
fn count(text: &str) -> Option<u32> {
    if !text.bytes().all(|c| c.is_ascii_digit()) {
        return None;
    }
    text.parse::<u16>().ok().map(u32::from)
}

fn repetitions(suffix: &str) -> Option<(u32, Option<u32>)> {
    match suffix {
        "" => Some((1, Some(1))),
        "+" => Some((1, None)),
        "*" => Some((0, None)),
        "?" => Some((0, Some(1))),
        _ => {
            let bounds = suffix.strip_prefix('{')?.strip_suffix('}')?;
            let (lower, upper) = bounds.split_once(',').unwrap_or((bounds, bounds));
            let min = count(lower)?;
            if upper.is_empty() {
                return Some((min, None));
            }
            let max = count(upper)?;
            (min <= max).then_some((min, Some(max)))
        }
    }
}

fn parse(raw: &str) -> Option<RegexPattern> {
    let (literal, left, right) = match raw.strip_prefix("~r/") {
        Some(body) => (body, "\\A", "\\z"),
        None => (raw.strip_prefix('/')?, "^", "$"),
    };
    let (body, flags) = literal.split_once('/')?;
    if !matches!(flags, "" | "u")
        || body.contains("#{")
        || !body.bytes().all(|c| (b' '..=b'~').contains(&c))
    {
        return None;
    }
    let start = body.starts_with(left);
    let end = body.ends_with(right);
    let core = body.strip_prefix(left).unwrap_or(body);
    let core = core.strip_suffix(right).unwrap_or(core);
    if core.contains('\\') || ".^$|?*+(){}]".contains(core.chars().next()?) {
        return None;
    }
    let (chars, suffix) = match core.strip_prefix('[') {
        Some(class) => class.split_once(']')?,
        None => core.split_at(1),
    };
    let ranges = character_ranges(chars)?;
    let (min, max) = repetitions(suffix)?;
    let javascript = format!(
        "/{}{core}{}/{flags}",
        if start { "^" } else { "" },
        if end { "$" } else { "" }
    );
    let elixir = format!(
        "~r/{}{core}{}/{flags}",
        if start { "\\A" } else { "" },
        if end { "\\z" } else { "" }
    );
    Some(RegexPattern {
        javascript,
        elixir,
        ranges,
        min,
        max,
        start,
        end,
    })
}

pub(super) fn parse_regex_pattern(raw: &str) -> Result<RegexPattern, String> {
    parse(raw).ok_or_else(|| format!("Unsupported regex literal {raw}"))
}

#[cfg(test)]
mod tests {
    use super::parse_regex_pattern;

    #[test]
    fn absolute_anchors_and_trailing_hyphen() {
        let pattern = parse_regex_pattern("/^[A-Za-z0-9_-]+$/u").unwrap();
        assert_eq!(pattern.elixir, r"~r/\A[A-Za-z0-9_-]+\z/u");
        assert_eq!(
            pattern.ranges,
            [(65, 90), (97, 122), (48, 57), (95, 95), (45, 45)]
        );
        assert!(pattern.start && pattern.end);
        assert_eq!((pattern.min, pattern.max), (1, None));
        assert_eq!(parse_regex_pattern(&pattern.elixir).unwrap(), pattern);
    }

    #[test]
    fn large_classes_merge_adjacent_and_overlapping_ranges() {
        let raw = format!("/[{}b-ea-c0-9]/", "f".repeat(33));
        let pattern = parse_regex_pattern(&raw).unwrap();
        assert_eq!(pattern.ranges, [(48, 57), (97, 102)]);
    }

    #[test]
    fn repetition_bounds() {
        for (raw, min, max) in [
            ("/a*/", 0, None),
            ("/a?/", 0, Some(1)),
            ("/a/", 1, Some(1)),
            ("/^a{2}/", 2, Some(2)),
            ("/a{2,}$/", 2, None),
            ("/a{2,5}/", 2, Some(5)),
        ] {
            let pattern = parse_regex_pattern(raw).unwrap();
            assert_eq!((pattern.min, pattern.max), (min, max));
            assert_eq!(parse_regex_pattern(&pattern.elixir).unwrap(), pattern);
        }
    }

    #[test]
    fn unsupported_literals() {
        for raw in [
            "/a/g",
            "/a/uu",
            r"/\d+/",
            "/[^a]/",
            "/[z-a]/",
            "/[a/",
            "/[]/",
            "/a{3,2}/",
            "/a{65536}/",
            "/a++/",
            "/./",
            "/é/",
            "/#{2}/",
            "~r/a$/",
        ] {
            assert_eq!(
                parse_regex_pattern(raw).unwrap_err(),
                format!("Unsupported regex literal {raw}")
            );
        }
    }
}
