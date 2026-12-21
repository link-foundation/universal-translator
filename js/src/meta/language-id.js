// Split at the first @. A missing version differs from an empty version.
export function splitVersion(identifier) {
  const at = identifier.indexOf('@');
  return at < 0
    ? { id: identifier, version: undefined }
    : { id: identifier.slice(0, at), version: identifier.slice(at + 1) };
}
