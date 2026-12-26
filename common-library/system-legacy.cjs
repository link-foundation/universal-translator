// Pre-worker_threads Node uses isolated child processes. One dedicated
// duplex descriptor keeps the synchronous protocol separate from stdio.
/* eslint-disable no-var, object-shorthand, prefer-arrow-callback -- ES5 runtime. */
'use strict';
var fs = require('fs');
var service;

function spawn(mode) {
  var child = require('child_process').spawn(
    process.execPath,
    [__filename, mode],
    {
      stdio: ['ignore', 'ignore', 'inherit', 'pipe'],
    }
  );
  var pipe = child.stdio[3];
  var handle = pipe._handle;
  pipe.pause();
  handle.readStop();
  if (handle.setBlocking) {
    handle.setBlocking(true);
  }
  pipe.unref();
  child.unref();
  var fd = handle.fd;
  function transfer(bytes, offset, read) {
    try {
      var n = (read ? fs.readSync : fs.writeSync)(
        fd,
        bytes,
        offset,
        bytes.length - offset,
        null
      );
      if (!n) {
        throw new Error('Worker closed its control pipe');
      }
      return n;
    } catch (error) {
      if (error.code === 'EAGAIN' || error.code === 'EINTR') {
        return 0;
      }
      throw error;
    }
  }
  return {
    send: function (data) {
      var line = `${JSON.stringify(data)}\n`;
      var bytes = Buffer.from ? Buffer.from(line) : new Buffer(line);
      var offset = 0;
      while (offset < bytes.length) {
        offset += transfer(bytes, offset, false);
      }
    },
    join: function () {
      var chunk = Buffer.alloc ? Buffer.alloc(8192) : new Buffer(8192);
      var response = '';
      while (response.slice(-1) !== '\n') {
        var n = transfer(chunk, 0, true);
        response += chunk.toString('ascii', 0, n);
      }
      if (mode === 'work') {
        pipe.destroy();
      }
      var packet = JSON.parse(response);
      if (packet.error) {
        throw new Error(packet.error);
      }
      if (packet.bytes === undefined) {
        return packet.result;
      }
      var bytes = Buffer.from
        ? Buffer.from(packet.bytes, 'base64')
        : new Buffer(packet.bytes, 'base64');
      var text = bytes.toString('utf8');
      var encoded = Buffer.from ? Buffer.from(text) : new Buffer(text);
      if (encoded.toString('base64') !== packet.bytes) {
        throw new Error('Invalid TCP UTF-8');
      }
      return text;
    },
  };
}

if (require.main === module) {
  var system = require('./system.cjs');
  var socket = new (require('net').Socket)({
    fd: 3,
    readable: true,
    writable: true,
  });
  var lines = require('readline').createInterface({
    input: socket,
    terminal: false,
  });
  socket.on('end', function () {
    process.exit(0);
  });
  function reply(_, error, result) {
    var value = error
      ? { error: String(error) }
      : Buffer.isBuffer(result)
        ? { bytes: result.toString('base64') }
        : { result: result };
    socket.write(
      `${JSON.stringify(value).replace(/[\x80-\uffff]/g, function (c) {
        return `\\u${`000${c.charCodeAt(0).toString(16)}`.slice(-4)}`;
      })}\n`
    );
  }
  if (process.argv[2] === 'work') {
    lines.once('line', function (line) {
      system.compute(JSON.parse(line), reply);
    });
  } else {
    system.serve(function (handler) {
      lines.on('line', function (line) {
        handler(JSON.parse(line));
      });
    }, reply);
  }
}

module.exports = {
  start: function (source) {
    var handle = spawn('work');
    handle.send(source);
    return handle;
  },
  call: function (message) {
    if (!service) {
      service = spawn('net');
    }
    service.send(message);
    return service.join();
  },
};
