import 'dart:convert';

void report(String sample) {
  print(sample.runes.length);
  print(utf8.encode(sample).length);
}

void main() {
  report('møøse');
  report('𝔘𝔫𝔦𝔠𝔬𝔡𝔢');
  report('J̲o̲s̲é̲');
  report('');
}
