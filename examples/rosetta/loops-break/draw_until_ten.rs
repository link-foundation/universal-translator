// Universal Translator bounded random operation: ut_random_below2
#[cfg(ut_replay_random)]
fn ut_random_below2(limit: i64) -> i64 {
    unsafe extern "C" {
        fn ut_host_random_below(bound: u64) -> u64;
    }
    // The replay host takes and returns integers of this width.
    unsafe { ut_host_random_below(limit as u64) as i64 }
}

#[cfg(not(ut_replay_random))]
fn ut_random_below2(limit: i64) -> i64 {
    use std::collections::hash_map::RandomState;
    use std::hash::{BuildHasher, Hasher};
    use std::sync::OnceLock;
    use std::sync::atomic::{AtomicU64, Ordering};

    static STATE: OnceLock<AtomicU64> = OnceLock::new();
    assert!((1..=2147483647).contains(&limit), "invalid bounded random draw");
    let bound = limit as u64;
    let threshold = bound.wrapping_neg() % bound;
    let state = STATE.get_or_init(|| AtomicU64::new(RandomState::new().build_hasher().finish()));
    loop {
        // SplitMix64 produces a full-width word before rejection sampling.
        let step = 0x9e3779b97f4a7c15;
        let mut word = state.fetch_add(step, Ordering::Relaxed).wrapping_add(step);
        word = (word ^ (word >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        word = (word ^ (word >> 27)).wrapping_mul(0x94d049bb133111eb);
        word ^= word >> 31;
        if word >= threshold {
            return (word % bound) as i64;
        }
    }
}

fn main() {
    while true {
        let chosen = ut_random_below2(20);
        println!("{}", chosen);
        if chosen == 10 {
            break;
        }
        let other = ut_random_below2(20);
        println!("{}", other);
    }
}
