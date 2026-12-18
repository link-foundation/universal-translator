# Parse the local fixtures without evaluating program text.
require 'json'
require 'prism'
cases = JSON.parse(File.read('data/grammars/ruby/scanner-samples.json'))
Dir['examples/rosetta/[0-9]*.json'].each do |path|
  source = JSON.parse(File.read(path)).dig('sources', 'ruby')
  cases << {'feature' => File.basename(path), 'ok' => true, 'source' => source} if source
end
failed = false
cases.each do |sample|
  result = Prism.parse(sample.fetch('source'))
  ok = result.success?
  expected = sample.fetch('ok')
  puts JSON.generate(feature: sample.fetch('feature'), expected:, ok:, errors: result.errors.map(&:message))
  failed ||= expected != ok
end
exit 1 if failed
