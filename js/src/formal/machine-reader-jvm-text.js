export const stringClass = 'java/lang/String';

export function invokeJvmStringMethod(body, name, descriptor) {
  switch (name + descriptor) {
    case 'length()I': {
      const receiver = body.pop('text');
      body.pushInteger(
        'int',
        undefined,
        ['host-io', 'text_utf16_length'],
        true
      );
      body.stack.at(-1).textLengthOf = receiver.textLocal;
      return;
    }
    case 'codePointCount(II)I': {
      const end = body.pop('int');
      const start = body.pop('int');
      const receiver = body.pop('text');
      // Only a length taken from the same local before any intervening text
      // assignment proves the complete UTF-16 range.
      if (
        start.value !== 0n ||
        !receiver.textLocal ||
        end.textLengthOf !== receiver.textLocal
      ) {
        throw body.reader.error(
          'codePointCount requires the full range of the same string'
        );
      }
      body.code.push(['pop'], ['pop']);
      body.pushInteger(
        'int',
        undefined,
        ['host-io', 'text_scalar_length'],
        true
      );
      return;
    }
    case 'getBytes(Ljava/lang/String;)[B': {
      const encoding = body.pop('text').value;
      if (encoding?.toUpperCase() !== 'UTF-8') {
        throw body.reader.error(
          'String.getBytes requires an explicit UTF-8 literal'
        );
      }
      body.pop('text');
      body.code.push(['pop']);
      // arraylength consumes this temporary byte array and lifts the byte count.
      body.push({ type: 'utf8-bytes', width: 1 });
      return;
    }
    default:
      throw body.reader.error(
        `unsupported virtual method ${stringClass}.${name}${descriptor}`
      );
  }
}
