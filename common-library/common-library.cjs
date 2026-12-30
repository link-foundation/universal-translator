// Node 0.10 has synchronous file descriptors but no ES modules or Buffer.from.
/* eslint-disable no-var, object-shorthand -- This runtime must parse as ES5. */
'use strict';

var fs = require('fs');

function bufferOf(bytes) {
  return Buffer.from ? Buffer.from(bytes) : new Buffer(bytes);
}

function readByte() {
  var byte = bufferOf([0]);
  return fs.readSync(0, byte, 0, 1, null) ? byte[0] : -1;
}

function readCharacter() {
  var bytes = bufferOf([0, 0, 0, 0]);
  if (!fs.readSync(0, bytes, 0, 1, null)) {
    return '';
  }
  var width = bytes[0] < 128 ? 1 : bytes[0] < 224 ? 2 : bytes[0] < 240 ? 3 : 4;
  for (var i = 1; i < width; i++) {
    if (!fs.readSync(0, bytes, i, 1, null)) {
      throw new Error('Truncated UTF-8 character');
    }
  }
  return bytes.toString('utf8', 0, width);
}

function readLine() {
  var byte = bufferOf([0]);
  var bytes = [];
  while (fs.readSync(0, byte, 0, 1, null)) {
    if (byte[0] === 10) {
      if (bytes[bytes.length - 1] === 13) {
        bytes.pop();
      }
      break;
    }
    bytes.push(byte[0]);
  }
  return bufferOf(bytes).toString('utf8');
}

function readFile(path) {
  return fs.readFileSync(path, 'utf8');
}

function readFileLines(path) {
  var lines = readFile(path).split(/\r?\n/);
  if (lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

function appendFile(path, text) {
  fs.appendFileSync(path, text, 'utf8');
}

function readFileBytes(path) {
  return Array.prototype.slice.call(fs.readFileSync(path));
}

function writeFile(path, text) {
  fs.writeFileSync(path, text, 'utf8');
}

function writeFileBytes(path, bytes) {
  if (!Array.isArray(bytes)) {
    throw new TypeError('Expected an array of bytes');
  }
  for (var index = 0; index < bytes.length; index++) {
    var value = bytes[index];
    if (value !== value >>> 0 || value > 255) {
      throw new RangeError('Expected an unsigned byte');
    }
  }
  fs.writeFileSync(path, bufferOf(bytes));
}

function matchesEntry(path, method, follow) {
  try {
    var info = follow ? fs.statSync(path) : fs.lstatSync(path);
    return info[method]();
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      return false;
    }
    throw error;
  }
}

function isFile(path) {
  return matchesEntry(path, 'isFile', true);
}

function isDirectory(path) {
  return matchesEntry(path, 'isDirectory', true);
}

function isSymlink(path) {
  return matchesEntry(path, 'isSymbolicLink', false);
}

// Node 0.10 lacks Buffer.compare. UTF-8 byte order is scalar order.
function compareNames(a, b) {
  var left = bufferOf(a);
  var right = bufferOf(b);
  for (var i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) {
      return left[i] - right[i];
    }
  }
  return left.length - right.length;
}

function listDirectory(path) {
  return fs.readdirSync(path).sort(compareNames);
}

function realPath(path) {
  return fs.realpathSync(path);
}

function fileSize(path) {
  return fs.statSync(path).size;
}

function makeDirectory(path) {
  try {
    fs.mkdirSync(path);
  } catch (error) {
    if (error.code !== 'EEXIST' || !isDirectory(path)) {
      throw error;
    }
  }
}

function removeFile(path) {
  fs.unlinkSync(path);
}

function removeDirectory(path) {
  fs.rmdirSync(path);
}

function renamePath(path, destination) {
  fs.renameSync(path, destination);
}

function tryTruncateFile(path, size) {
  if (size < 0 || size !== Math.floor(size)) {
    return false;
  }
  try {
    var fd = fs.openSync(path, 'r+');
    try {
      var info = fs.fstatSync(fd);
      if (!info.isFile() || size >= info.size) {
        return false;
      }
      fs.ftruncateSync(fd, size);
      return true;
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    if (!error.code) {
      throw error;
    }
    return false;
  }
}

function mapHas(map, key) {
  return Object.prototype.hasOwnProperty.call(map, key);
}

function compareKeys(left, right) {
  var a = bufferOf(left);
  var b = bufferOf(right);
  for (var i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return a.length - b.length;
}

function requireItem(items) {
  if (!items.length) {
    throw new RangeError('Collection is empty');
  }
}

module.exports = {
  mapCreate: function () {
    return Object.create(null);
  },
  mapSet: function (map, key, value) {
    map[key] = value;
  },
  mapHas: mapHas,
  mapGet: function (map, key) {
    if (!mapHas(map, key)) {
      throw new RangeError('Map key is absent');
    }
    return map[key];
  },
  mapKeys: function (map) {
    return Object.keys(map).sort(compareKeys);
  },
  mapSize: function (map) {
    return Object.keys(map).length;
  },
  stackCreate: function () {
    return [];
  },
  stackPush: function (items, value) {
    items.push(value);
  },
  stackPop: function (items) {
    requireItem(items);
    return items.pop();
  },
  stackPeek: function (items) {
    requireItem(items);
    return items[items.length - 1];
  },
  stackSize: function (items) {
    return items.length;
  },
  queueCreate: function () {
    return [];
  },
  queueEnqueue: function (items, value) {
    items.push(value);
  },
  queueDequeue: function (items) {
    requireItem(items);
    return items.shift();
  },
  queuePeek: function (items) {
    requireItem(items);
    return items[0];
  },
  queueSize: function (items) {
    return items.length;
  },

  readByte: readByte,
  readCharacter: readCharacter,
  readLine: readLine,
  readFile: readFile,
  readFileLines: readFileLines,
  writeFile: writeFile,
  appendFile: appendFile,
  isFile: isFile,
  isDirectory: isDirectory,
  isSymlink: isSymlink,
  listDirectory: listDirectory,
  realPath: realPath,
  fileSize: fileSize,
  makeDirectory: makeDirectory,
  removeFile: removeFile,
  removeDirectory: removeDirectory,
  renamePath: renamePath,
  tryTruncateFile: tryTruncateFile,
  readFileBytes: readFileBytes,
  writeFileBytes: writeFileBytes,
};

module.exports.threadStart = function (work) {
  return require('./system.cjs').threadStart(work);
};
module.exports.threadJoin = function (handle) {
  return require('./system.cjs').threadJoin(handle);
};
module.exports.tcpListen = function (host, port) {
  return require('./system.cjs').tcpListen(host, port);
};
module.exports.tcpConnect = function (host, port) {
  return require('./system.cjs').tcpConnect(host, port);
};
module.exports.tcpLocalPort = function (listener) {
  return require('./system.cjs').tcpLocalPort(listener);
};
module.exports.tcpAccept = function (listener) {
  return require('./system.cjs').tcpAccept(listener);
};
module.exports.tcpSend = function (stream, text) {
  return require('./system.cjs').tcpSend(stream, text);
};
module.exports.tcpReceive = function (stream, count) {
  return require('./system.cjs').tcpReceive(stream, count);
};
module.exports.tcpClose = function (socket) {
  return require('./system.cjs').tcpClose(socket);
};
