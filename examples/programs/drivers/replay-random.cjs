/* eslint-disable no-var -- The driver also runs on Node 0.10. */

function installReplay(fixture) {
  var index = 0;
  Math.random = function () {
    if (index >= fixture.values.length) {
      throw new Error('random draw after fixture exhaustion');
    }
    // The midpoint of the desired bucket survives multiplication and flooring.
    return (fixture.values[index++] + 0.5) / fixture.bound;
  };
  return function verifyReplay() {
    if (index !== fixture.values.length) {
      throw new Error('program stopped with unused random draws');
    }
  };
}

if (require.main === module) {
  var args = process.argv;
  var verify = installReplay(JSON.parse(args[3]));
  process.argv = [args[0], args[2]].concat(args.slice(4));
  require(args[2]);
  verify();
}

module.exports = installReplay;
