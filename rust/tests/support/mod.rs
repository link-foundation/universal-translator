/// Keep translation assertions active even when CI skips target toolchains.
pub fn translation_only() -> bool {
    std::env::var("UT_TRANSLATION_ONLY").as_deref() == Ok("1")
}
