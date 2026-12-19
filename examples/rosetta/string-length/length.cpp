#include <codecvt>
#include <iostream>
#include <locale>
#include <string>

void report(std::string sample) {
    std::cout << std::wstring_convert<std::codecvt_utf8<char32_t>, char32_t>().from_bytes(sample.data(), sample.data() + sample.size()).size() << std::endl;
    std::cout << sample.size() << std::endl;
}

int main() {
    report("møøse");
    report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
    report("J̲o̲s̲é̲");
    report("");
}
