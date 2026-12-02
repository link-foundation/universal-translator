pub struct Setting {
    pub label: &'static str,
    pub enabled: bool,
    pub ratio: f64,
}

impl Setting {
    pub fn new(label: &'static str, enabled: bool, ratio: f64) -> Self {
        Self {
            label,
            enabled,
            ratio,
        }
    }
}

fn main() {
    let mut setting = Setting::new("north", true, 0.5);
    setting.label = "south";
    setting.enabled = false;
    setting.ratio = 3.5;
    println!("{} {} {}", setting.label, setting.enabled, setting.ratio);
}
