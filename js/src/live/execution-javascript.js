// The guest sees only QuickJS builtins and a string-only output channel.
// In particular no browser global or host object crosses the VM boundary.
const methods = [
  'fillRect',
  'strokeRect',
  'clearRect',
  'beginPath',
  'closePath',
  'moveTo',
  'lineTo',
  'arc',
  'ellipse',
  'fill',
  'stroke',
  'rect',
  'fillText',
  'strokeText',
  'save',
  'restore',
  'translate',
  'rotate',
  'scale',
  'quadraticCurveTo',
  'bezierCurveTo',
];
const properties = [
  'fillStyle',
  'strokeStyle',
  'lineWidth',
  'font',
  'textAlign',
  'globalAlpha',
];
const prelude = `
(() => {
  const send = globalThis.__send;
  delete globalThis.__send;
  const log = (...args) => send('log', args.map(value =>
    typeof value === 'object' ? JSON.stringify(value) : String(value)
  ).join(' ') + '\\n');
  globalThis.console = {log, info: log, warn: log, error: log, debug: log};
  globalThis.print = log;
  const context = {};
  for (const name of ${JSON.stringify(methods)}) {
    context[name] = (...args) => send(name, JSON.stringify(args));
  }
  for (const name of ${JSON.stringify(properties)}) {
    let current;
    Object.defineProperty(context, name, {
      set(value) { current = value; send(name, JSON.stringify([value])); },
      get() { return current; }
    });
  }
  const canvas = globalThis.canvas = {
    getContext: type => type === '2d' ? context : null
  };
  context.canvas = canvas;
  for (const name of ['width', 'height']) {
    let size = name === 'width' ? 300 : 150;
    Object.defineProperty(canvas, name, {
      set(value) { size = Number(value); send(name, JSON.stringify([size])); },
      get() { return size; }
    });
  }
  globalThis.document = {
    getElementById: () => canvas, querySelector: () => canvas,
    createElement: name => name === 'canvas' ? canvas : null,
    body: { appendChild() {} }
  };
})();
`;

function drawing(
  createCanvas = (width, height) =>
    new globalThis.OffscreenCanvas(width, height)
) {
  let canvas;
  let count = 0;
  return {
    draw(name, payload) {
      count += 1;
      if (count > 50000 || payload.length > 65536) {
        throw new Error('Drawing limit exceeded');
      }
      canvas ??= createCanvas(300, 150);
      const args = JSON.parse(payload);
      if (
        !Array.isArray(args) ||
        args.length > 8 ||
        args.some(
          (value) => !['boolean', 'number', 'string'].includes(typeof value)
        )
      ) {
        throw new Error('Invalid drawing arguments');
      }
      const context = canvas.getContext('2d');
      if (name === 'width' || name === 'height') {
        canvas[name] = Math.max(1, Math.min(Number(args[0]) || 1, 2048));
      } else if (properties.includes(name)) {
        context[name] = args[0];
      } else if (methods.includes(name)) {
        context[name](...args);
      }
    },
    async image() {
      if (!canvas) {
        return undefined;
      }
      if (canvas.toDataURL) {
        return canvas.toDataURL('image/png');
      }
      const blob = await canvas.convertToBlob();
      return new globalThis.FileReaderSync().readAsDataURL(blob);
    },
  };
}

export async function runJavaScript(code, write, createCanvas) {
  const { getQuickJS } = await import('quickjs-emscripten');
  const engine = await getQuickJS();
  const vm = engine.newContext();
  const frame = drawing(createCanvas);
  function evaluate(script) {
    const result = vm.evalCode(script);
    if (result.error) {
      const error = result.error.consume((handle) => vm.dump(handle));
      throw new Error(error?.message ?? String(error));
    }
    result.value.dispose();
  }
  try {
    vm.runtime.setMemoryLimit(32 * 1024 * 1024);
    const send = vm.newFunction('__send', (name, value) => {
      const channel = vm.getString(name);
      const payload = vm.getString(value);
      if (channel === 'log') {
        write(payload);
      } else {
        frame.draw(channel, payload);
      }
    });
    send.consume((handle) => vm.setProp(vm.global, '__send', handle));
    evaluate(prelude);
    evaluate(code);
    vm.unwrapResult(vm.runtime.executePendingJobs());
    return await frame.image();
  } finally {
    vm.dispose();
  }
}
