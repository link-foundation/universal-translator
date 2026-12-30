import { it, expect } from 'test-anywhere';
import { wasmLoopback } from '../src/formal/wasm-loopback.js';

it('isolates WebAssembly loopback sockets and reads exact UTF-8 byte counts', () => {
  const first = wasmLoopback(String, String);
  const second = wasmLoopback(String, String);
  const listener = first.tcp_listen('127.0.0.1', 0n);
  const port = first.tcp_local_port(listener);
  expect(() => second.tcp_connect('localhost', port)).toThrow(/refused/u);
  expect(() => first.tcp_connect('example.invalid', port)).toThrow(/loopback/u);
  const a = first.tcp_connect('localhost', port);
  const b = first.tcp_accept(listener);
  first.tcp_send(a, 'héllo');
  first.tcp_close(a);
  expect(first.tcp_receive(b, 3n)).toBe('hé');
  expect(first.tcp_receive(b, 3n)).toBe('llo');
  expect(() => first.tcp_receive(b, 1n)).toThrow(/Insufficient/u);
  first.tcp_close(b);
  first.tcp_close(listener);
  expect(() => first.tcp_close(listener)).toThrow(/Invalid/u);
});
