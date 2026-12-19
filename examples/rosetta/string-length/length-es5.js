function report(sample) {
  console.log(
    sample.replace(new RegExp('[\\uD800-\\uDBFF][\\uDC00-\\uDFFF]', 'g'), 'a')
      .length
  );
  console.log(
    sample
      .replace(new RegExp('[\\uD800-\\uDBFF][\\uDC00-\\uDFFF]', 'g'), 'aaaa')
      .replace(new RegExp('[\\u0800-\\uFFFF]', 'g'), 'aaa')
      .replace(new RegExp('[\\u0080-\\u07FF]', 'g'), 'aa').length
  );
}

report('møøse');
report('𝔘𝔫𝔦𝔠𝔬𝔡𝔢');
report('J̲o̲s̲é̲');
report('');
