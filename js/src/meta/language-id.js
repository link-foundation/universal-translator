// "python@2" -> { id: 'python', version: '2' }.
export function splitVersion(identifier) {
  const at = identifier.indexOf('@');
  return at < 0
    ? { id: identifier, version: undefined }
    : { id: identifier.slice(0, at), version: identifier.slice(at + 1) };
}
