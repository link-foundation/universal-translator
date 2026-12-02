const { extract } = require('tar');
const { extractWith } = require('./extraction.cjs');

module.exports = { extract: extractWith(extract) };
