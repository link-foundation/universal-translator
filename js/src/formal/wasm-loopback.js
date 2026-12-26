// A synchronous, instance-local transport for hosts without a socket API.
// Connect queues a peer before accept. Only bytes written by another socket
// in this instance are readable, and no request ever reaches the network.
export function wasmLoopback(text, intern, limit = Infinity) {
  const listeners = new Map();
  const handles = new Map();
  const encoder = new globalThis.TextEncoder();
  const decoder = new globalThis.TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  });
  let next = 0n;
  let allocated = 0;
  function reserve(count) {
    if (allocated + count > limit) {
      throw new RangeError('Loopback storage limit exceeded');
    }
    allocated += count;
  }
  function add(socket) {
    reserve(1);
    handles.set(++next, socket);
    return next;
  }
  function get(handle, kind) {
    const socket = handles.get(handle);
    if (!socket || (kind && socket.kind !== kind)) {
      throw new Error('Invalid WebAssembly socket handle');
    }
    return socket;
  }
  function endpoint(host, port) {
    const name = text(host);
    if (
      !['localhost', '127.0.0.1', '::1'].includes(name) ||
      port < 0n ||
      port > 65535n
    ) {
      throw new Error(
        'WebAssembly sockets require a local loopback address and valid port'
      );
    }
    return name === 'localhost' ? '127.0.0.1' : name;
  }
  return {
    tcp_listen(host, port) {
      const address = endpoint(host, port);
      if (port === 0n) {
        port = 49152n;
        while (listeners.has(port)) {
          port++;
        }
      }
      if (port > 65535n || listeners.has(port)) {
        throw new Error('Loopback port unavailable');
      }
      const socket = { kind: 'listener', address, port, pending: [] };
      const handle = add(socket);
      listeners.set(port, socket);
      return handle;
    },
    tcp_local_port: (handle) => get(handle, 'listener').port,
    tcp_connect(host, port) {
      const address = endpoint(host, port);
      const listener = listeners.get(port);
      if (!listener || listener.address !== address) {
        throw new Error('Loopback connection refused');
      }
      const client = { kind: 'stream', bytes: [] };
      const server = { kind: 'stream', bytes: [], peer: client };
      client.peer = server;
      const result = add(client);
      listener.pending.push(add(server));
      return result;
    },
    tcp_accept(handle) {
      const peer = get(handle, 'listener').pending.shift();
      if (peer === undefined) {
        throw new Error('No pending loopback connection');
      }
      return peer;
    },
    tcp_send(handle, value) {
      const { peer } = get(handle, 'stream');
      if (peer.closed) {
        throw new Error('Loopback peer closed');
      }
      const data = encoder.encode(text(value));
      reserve(data.length);
      for (const byte of data) {
        peer.bytes.push(byte);
      }
      return 0n;
    },
    tcp_receive(handle, count) {
      const { bytes } = get(handle, 'stream');
      if (count < 0n || count > BigInt(bytes.length)) {
        throw new Error('Insufficient loopback bytes');
      }
      allocated -= Number(count);
      return intern(
        decoder.decode(Uint8Array.from(bytes.splice(0, Number(count))))
      );
    },
    tcp_close(handle) {
      const socket = get(handle);
      if (socket.kind === 'listener') {
        listeners.delete(socket.port);
        for (const pending of socket.pending) {
          const peer = get(pending);
          peer.closed = true;
          allocated -= 1 + peer.bytes.length;
          handles.delete(pending);
        }
      } else {
        socket.closed = true;
        allocated -= socket.bytes.length;
        socket.bytes = [];
      }
      allocated--;
      handles.delete(handle);
      return 0n;
    },
  };
}
