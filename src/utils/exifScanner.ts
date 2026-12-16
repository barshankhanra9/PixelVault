export interface MetadataScanResult {
  hasExif: boolean;
  hasGps: boolean;
  hasXmpOrIptc: boolean;
  markerCount: number;
  summary: string;
}

function matchAscii(view: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > view.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (view[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function containsAscii(view: Uint8Array, start: number, end: number, needle: string): boolean {
  const limit = Math.min(end, view.length) - needle.length;
  for (let i = start; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (view[i + j] !== needle.charCodeAt(j)) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

/**
 * Inspects JPEG/PNG binary headers purely in memory to detect EXIF, GPS, XMP, or IPTC
 * metadata segments without loading heavy external parsers.
 */
export async function scanImageMetadata(blob: Blob): Promise<MetadataScanResult> {
  const sliceLen = Math.min(blob.size, 256 * 1024);
  const buf = await blob.slice(0, sliceLen).arrayBuffer();
  const bytes = new Uint8Array(buf);

  let hasExif = false;
  let hasGps = false;
  let hasXmpOrIptc = false;
  let markerCount = 0;

  // JPEG SOI: 0xFF 0xD8
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      // SOS (0xDA) or EOI (0xD9) starts compressed image stream
      if (marker === 0xda || marker === 0xd9) break;
      // Standalone markers
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (segLen < 2) break;
      const segStart = offset + 4;
      const segEnd = Math.min(bytes.length, offset + 2 + segLen);

      if (marker === 0xe1) {
        if (matchAscii(bytes, segStart, 'Exif')) {
          hasExif = true;
          markerCount++;
          // Check for GPS IFD tag (0x8825) or "GPS" ASCII marker inside TIFF header
          for (let k = segStart; k < segEnd - 2; k++) {
            if (
              (bytes[k] === 0x88 && bytes[k + 1] === 0x25) ||
              (bytes[k] === 0x25 && bytes[k + 1] === 0x88)
            ) {
              hasGps = true;
              break;
            }
          }
          if (!hasGps && containsAscii(bytes, segStart, segEnd, 'GPS')) {
            hasGps = true;
          }
        } else if (containsAscii(bytes, segStart, Math.min(segEnd, segStart + 40), 'ns.adobe.com/xap')) {
          hasXmpOrIptc = true;
          markerCount++;
        }
      } else if (marker === 0xed) {
        hasXmpOrIptc = true;
        markerCount++;
      }

      offset += 2 + segLen;
    }
  } else if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    // PNG chunks: look for eXIf, tEXt, iTXt, zTXt
    let offset = 8;
    while (offset + 8 < bytes.length) {
      const len =
        ((bytes[offset] << 24) >>> 0) +
        (bytes[offset + 1] << 16) +
        (bytes[offset + 2] << 8) +
        bytes[offset + 3];
      const type = String.fromCharCode(
        bytes[offset + 4],
        bytes[offset + 5],
        bytes[offset + 6],
        bytes[offset + 7]
      );
      if (type === 'eXIf') {
        hasExif = true;
        markerCount++;
      } else if (type === 'iTXt' || type === 'tEXt' || type === 'zTXt') {
        hasXmpOrIptc = true;
        markerCount++;
      }
      if (type === 'IEND') break;
      offset += 12 + len;
    }
  }

  const tags: string[] = [];
  if (hasExif) tags.push('EXIF Camera Info');
  if (hasGps) tags.push('GPS Coordinates');
  if (hasXmpOrIptc) tags.push('XMP/Text Tags');

  return {
    hasExif,
    hasGps,
    hasXmpOrIptc,
    markerCount,
    summary: tags.length > 0 ? tags.join(' · ') : 'No EXIF/GPS metadata found',
  };
}
