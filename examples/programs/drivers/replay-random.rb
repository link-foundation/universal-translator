require 'json'

program = ARGV.shift
fixture = JSON.parse(ARGV.shift)
draws = fixture.fetch('values')
bound = fixture.fetch('bound')
index = 0
draw = proc do |requested|
  raise 'random draw after fixture exhaustion' if index >= draws.length
  raise 'random draw bound differs from fixture' unless requested == bound

  value = draws[index]
  index += 1
  value
end

Kernel.send(:define_method, :rand, &draw)
Kernel.send(:module_function, :rand)
$PROGRAM_NAME = program
load program
raise 'program stopped with unused random draws' if index < draws.length
