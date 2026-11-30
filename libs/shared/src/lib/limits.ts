/** Anti-abuse limit: a single diagram's Mermaid source may not exceed 1 MB. */
export const MAX_DIAGRAM_BYTES = 1024 * 1024;

export const MAX_TITLE_LENGTH = 200;
export const MAX_FOLDER_NAME_LENGTH = 120;

const encoder = new TextEncoder();

/** Size of a string once encoded as UTF-8, which is how diagrams are stored. */
export function utf8ByteLength(value: string): number {
  return encoder.encode(value).byteLength;
}

export function isWithinDiagramLimit(code: string): boolean {
  // Cheap pre-checks first: every UTF-16 code unit encodes to between 1 and
  // 3 UTF-8 bytes, so most strings never need to be encoded to decide.
  if (code.length > MAX_DIAGRAM_BYTES) return false;
  if (code.length * 3 <= MAX_DIAGRAM_BYTES) return true;
  return utf8ByteLength(code) <= MAX_DIAGRAM_BYTES;
}
