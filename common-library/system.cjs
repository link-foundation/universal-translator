// The socket event loop must remain live while the caller blocks in accept,
// receive or connect. A separate worker owns all sockets for one program.
/* eslint-disable no-var, object-shorthand, prefer-arrow-callback -- Also loaded by ES5 Node. */
'use strict';

var net = require('net');
var threads =
  typeof SharedArrayBuffer === 'function' && require('worker_threads');
var next = 1;
var workers = Object.create(null);
var service;

function serve(request, reply) {
  var sockets = Object.create(null);
  function remember(socket) {
    var id = next++;
    sockets[id] = socket;
    socket.on('error', function (error) {
      socket.failure = error;
      if (socket.waiting) {
        socket.waiting();
      }
    });
    return id;
  }
  function receive(socket, count, done) {
    var chunks = [];
    function read(data) {
      var take = Math.min(count, data.length);
      chunks.push(data.slice(0, take));
      count -= take;
      if (count === 0) {
        socket.pause();
        socket.remaining = data.slice(take);
        finish(null, Buffer.concat(chunks));
      }
    }
    function eof() {
      finish(socket.failure || new Error('Short TCP read'));
    }
    function finish(error, value) {
      socket.removeListener('data', read);
      socket.removeListener('end', eof);
      socket.removeListener('close', eof);
      socket.waiting = null;
      done(error, value);
    }
    if (socket.remaining || !count) {
      var pending = socket.remaining || buffer('');
      socket.remaining = null;
      read(pending);
      if (!count) {
        return;
      }
    }
    if (socket.readableEnded || socket.destroyed) {
      return eof();
    }
    socket.waiting = eof;
    socket.once('end', eof);
    socket.once('close', eof);
    socket.on('data', read);
    socket.resume();
  }
  request(function (message, channel) {
    var op = message[0],
      arg = message[1],
      value = message[2];
    var socket = sockets[arg];
    var sent = false;
    function done(error, result) {
      if (sent) {
        return;
      }
      sent = true;
      reply(channel, error, result);
    }
    function ready() {
      socket.waiting = null;
      done(socket.failure, id);
    }
    try {
      if (op === 'listen' || op === 'connect') {
        socket = op === 'listen' ? net.createServer() : new net.Socket();
        var id = remember(socket);
        socket.waiting = ready;
        if (op === 'listen') {
          socket.pendingPeers = [];
          socket.on('connection', function (peer) {
            peer.pause();
            socket.pendingPeers.push(remember(peer));
            if (socket.accept) {
              socket.accept();
            }
          });
          socket.listen(value, arg, ready);
        } else {
          socket.connect(value, arg, ready);
        }
      } else if (!socket) {
        done(new Error('Invalid TCP handle'));
      } else if (op === 'close') {
        delete sockets[arg];
        if (socket.pendingPeers) {
          socket.close();
          socket.pendingPeers.forEach(function (peer) {
            sockets[peer].destroy();
            delete sockets[peer];
          });
        } else {
          socket.end();
        }
        done();
      } else if (socket.failure) {
        done(socket.failure);
      } else if (op === 'port') {
        done(null, socket.address().port);
      } else if (op === 'accept') {
        socket.accept = socket.waiting = function () {
          socket.accept = socket.waiting = null;
          done(socket.failure, socket.pendingPeers.shift());
        };
        if (socket.pendingPeers.length) {
          socket.accept();
        }
      } else if (op === 'send') {
        socket.write(value, 'utf8', done);
      } else {
        receive(socket, value, done);
      }
    } catch (error) {
      done(error);
    }
  });
}

function buffer(value) {
  return Buffer.from ? Buffer.from(value) : new Buffer(value);
}

// Only the program's own closed, zero-argument worker is sent to a new VM.
function compute(source, reply) {
  try {
    var result = require('vm').runInThisContext(`(${source})()`);
    if (
      typeof result !== 'number' ||
      !isFinite(result) ||
      Math.floor(result) !== result
    ) {
      throw new Error('Expected integer worker result');
    }
    reply(null, null, result);
  } catch (error) {
    reply(null, error);
  }
}

function channel(size) {
  return new SharedArrayBuffer(8 + Math.max(size || 0, 1024));
}

function deliver(shared, error, result) {
  var bytes = error
    ? buffer(String(error))
    : Buffer.isBuffer(result)
      ? result
      : buffer(String(result || 0));
  var state = new Int32Array(shared, 0, 2);
  var output = new Uint8Array(shared, 8);
  state[1] = Math.min(output.length, bytes.length);
  output.set(bytes.slice(0, state[1]));
  Atomics.store(state, 0, error ? -1 : 1);
  Atomics.notify(state, 0);
}
function wait(shared, text) {
  var state = new Int32Array(shared, 0, 2);
  Atomics.wait(state, 0, 0);
  var bytes = buffer(new Uint8Array(shared, 8, state[1]));
  if (state[0] < 0) {
    throw new Error(bytes.toString());
  }
  if (!text) {
    return Number(bytes.toString());
  }
  var decoded = bytes.toString('utf8');
  if (!buffer(decoded).equals(bytes)) {
    throw new Error('Invalid TCP UTF-8');
  }
  return decoded;
}

function start(source) {
  var ready = channel();
  var worker = new threads.Worker(__filename, {
    workerData: { utSystem: true, ready: ready, source: source },
  });
  worker.unref();
  return { worker: worker, ready: ready, handles: 0 };
}

function call(op, arg, value) {
  if (module.exports.trace) {
    module.exports.trace(op);
  }
  var text = op === 'receive';
  if (text && (value < 0 || Math.floor(value) !== value)) {
    throw new RangeError('Invalid TCP byte count');
  }
  var message = [op, arg, value];
  if (!threads) {
    return legacy().call(message, text);
  }
  if (!service) {
    service = start();
    wait(service.ready);
  }
  var shared = channel(text ? value : 0);
  service.worker.postMessage([message, shared]);
  try {
    var result = wait(shared, text);
    if (op === 'listen' || op === 'connect' || op === 'accept') {
      service.handles++;
    }
    if (op === 'close') {
      service.handles--;
    }
    if (module.exports.trace) {
      module.exports.trace(`${op} complete`);
    }
    return result;
  } finally {
    if (!service.handles) {
      service.worker.terminate();
      service = null;
    }
  }
}

function threadStart(work) {
  var id = next++;
  var source = Function.prototype.toString.call(work);
  workers[id] = threads ? start(source) : legacy().start(source);
  return id;
}
function threadJoin(id) {
  var handle = workers[id];
  if (!handle) {
    throw new Error('Unknown or already joined worker');
  }
  delete workers[id];
  return threads ? wait(handle.ready) : handle.join();
}

function legacy() {
  return require('./system-legacy.cjs');
}
if (threads && threads.workerData && threads.workerData.utSystem) {
  var data = threads.workerData;
  if (data.source) {
    compute(data.source, function (_, error, value) {
      deliver(data.ready, error, value);
    });
  } else {
    serve(function (handler) {
      threads.parentPort.on('message', function (packet) {
        handler(packet[0], packet[1]);
      });
    }, deliver);
    deliver(data.ready);
  }
}

module.exports = {
  serve: serve,
  compute: compute,
  threadStart: threadStart,
  threadJoin: threadJoin,
  tcpListen: function (host, port) {
    return call('listen', host, port);
  },
  tcpLocalPort: function (listener) {
    return call('port', listener);
  },
  tcpConnect: function (host, port) {
    return call('connect', host, port);
  },
  tcpAccept: function (listener) {
    return call('accept', listener);
  },
  tcpSend: function (stream, text) {
    call('send', stream, text);
  },
  tcpReceive: function (stream, count) {
    return call('receive', stream, count);
  },
  tcpClose: function (socket) {
    call('close', socket);
  },
};
