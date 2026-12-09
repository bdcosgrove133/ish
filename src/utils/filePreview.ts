export type PreviewFileKind =
  | 'image'
  | 'markdown'
  | 'json'
  | 'csv'
  | 'code'
  | 'text'
  | 'binary';

export interface FilePreviewMeta {
  kind: PreviewFileKind;
  label: string;
  extension: string;
  mimeType: string;
  lineCount: number;
  byteSize: number;
  isBinaryEnvelope: boolean;
}

export interface ParsedBinaryEnvelope {
  isEnvelope: boolean;
  originalName?: string;
  mimeType?: string;
  declaredSize?: number;
  base64Payload: string;
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  bmp: 'image/bmp',
  avif: 'image/avif'
};

const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdx']);
const JSON_EXTENSIONS = new Set(['json', 'jsonl', 'geojson']);
const CSV_EXTENSIONS = new Set(['csv', 'tsv']);
const CODE_EXTENSIONS: Record<string, string> = {
  sh: 'Shell Script',
  bash: 'Bash Script',
  zsh: 'Zsh Config',
  py: 'Python',
  js: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  jsx: 'React JSX',
  ts: 'TypeScript',
  tsx: 'React TSX',
  c: 'C Source',
  h: 'C Header',
  cpp: 'C++ Source',
  sol: 'Solidity',
  rs: 'Rust',
  go: 'Go',
  html: 'HTML',
  htm: 'HTML',
  css: 'CSS',
  xml: 'XML',
  yml: 'YAML',
  yaml: 'YAML',
  toml: 'TOML',
  ini: 'INI Config',
  conf: 'Config',
  env: 'Environment',
  sql: 'SQL',
  pem: 'PEM Certificate',
  pub: 'Public Key'
};

const DOTFILE_LABELS: Record<string, { kind: PreviewFileKind; label: string }> = {
  '.zshrc': { kind: 'code', label: 'Zsh Config' },
  '.bashrc': { kind: 'code', label: 'Bash Config' },
  '.profile': { kind: 'code', label: 'Shell Profile' },
  '.ish_snippets': { kind: 'code', label: 'Shell Snippets' },
  '.env': { kind: 'code', label: 'Environment' },
  '.gitignore': { kind: 'text', label: 'Git Ignore' }
};

const NON_IMAGE_BINARY_EXTENSIONS = new Set([
  'pdf',
  'zip',
  'gz',
  'tar',
  'bz2',
  'xz',
  '7z',
  'wasm',
  'elf',
  'bin',
  'exe',
  'so',
  'o',
  'a',
  'sqlite',
  'db',
  'mp3',
  'mp4',
  'woff',
  'woff2'
]);

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpe?g|gif|webp|bmp|x-icon|vnd\.microsoft\.icon|avif|svg\+xml);(base64,|charset=utf-8,)/i;

export function getFileExtension(filename: string): string {
  const lower = filename.trim().toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === lower.length - 1) return '';
  return lower.slice(dotIdx + 1);
}

export function parseVfsBinaryEnvelope(content: string): ParsedBinaryEnvelope {
  if (!content.startsWith('# iSH-VFS Base64 Encoded Binary')) {
    return { isEnvelope: false, base64Payload: '' };
  }

  const lines = content.split(/\r?\n/);
  let originalName: string | undefined;
  let mimeType: string | undefined;
  let declaredSize: number | undefined;
  const payloadLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('# iSH-VFS Base64 Encoded Binary')) continue;
    if (line.startsWith('# original-name:')) {
      originalName = line.slice('# original-name:'.length).trim();
      continue;
    }
    if (line.startsWith('# mime:')) {
      mimeType = line.slice('# mime:'.length).trim();
      continue;
    }
    if (line.startsWith('# size:')) {
      const raw = line.slice('# size:'.length).trim();
      const parsed = parseInt(raw, 10);
      if (Number.isFinite(parsed)) declaredSize = parsed;
      continue;
    }
    if (line.startsWith('#')) continue;
    if (line.trim()) {
      payloadLines.push(line.trim());
    }
  }

  return {
    isEnvelope: true,
    originalName,
    mimeType,
    declaredSize,
    base64Payload: payloadLines.join('')
  };
}

export function decodeBinaryEnvelopeToBytes(content: string): Uint8Array | null {
  const env = parseVfsBinaryEnvelope(content);
  if (!env.isEnvelope || !env.base64Payload) return null;
  try {
    const bin = atob(env.base64Payload);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function detectPreviewFileKind(filename: string, content: string): FilePreviewMeta {
  const lowerName = filename.trim().toLowerCase();
  const ext = getFileExtension(filename);
  const envelope = parseVfsBinaryEnvelope(content);
  const byteSize = envelope.declaredSize ?? content.length;
  const lineCount = content.length === 0 ? 0 : content.split(/\r?\n/).length;

  if (ext in IMAGE_EXTENSIONS || (envelope.mimeType && envelope.mimeType.startsWith('image/'))) {
    const mimeType =
      (envelope.mimeType && envelope.mimeType.startsWith('image/')
        ? envelope.mimeType
        : IMAGE_EXTENSIONS[ext]) || 'image/png';
    return {
      kind: 'image',
      label: `${ext ? ext.toUpperCase() : 'Image'} Image`,
      extension: ext,
      mimeType,
      lineCount,
      byteSize,
      isBinaryEnvelope: envelope.isEnvelope
    };
  }

  if (MARKDOWN_EXTENSIONS.has(ext)) {
    return {
      kind: 'markdown',
      label: 'Markdown',
      extension: ext,
      mimeType: 'text/markdown',
      lineCount,
      byteSize,
      isBinaryEnvelope: false
    };
  }

  if (JSON_EXTENSIONS.has(ext)) {
    return {
      kind: 'json',
      label: ext === 'geojson' ? 'GeoJSON' : 'JSON',
      extension: ext,
      mimeType: 'application/json',
      lineCount,
      byteSize,
      isBinaryEnvelope: false
    };
  }

  if (CSV_EXTENSIONS.has(ext)) {
    return {
      kind: 'csv',
      label: ext === 'tsv' ? 'TSV Table' : 'CSV Table',
      extension: ext,
      mimeType: ext === 'tsv' ? 'text/tab-separated-values' : 'text/csv',
      lineCount,
      byteSize,
      isBinaryEnvelope: false
    };
  }

  if (envelope.isEnvelope || NON_IMAGE_BINARY_EXTENSIONS.has(ext)) {
    return {
      kind: 'binary',
      label: ext ? `${ext.toUpperCase()} Binary` : 'Binary File',
      extension: ext,
      mimeType: envelope.mimeType || 'application/octet-stream',
      lineCount,
      byteSize,
      isBinaryEnvelope: envelope.isEnvelope
    };
  }

  if (lowerName in DOTFILE_LABELS) {
    return {
      kind: DOTFILE_LABELS[lowerName].kind,
      label: DOTFILE_LABELS[lowerName].label,
      extension: ext,
      mimeType: 'text/plain',
      lineCount,
      byteSize,
      isBinaryEnvelope: false
    };
  }

  if (ext in CODE_EXTENSIONS) {
    return {
      kind: 'code',
      label: CODE_EXTENSIONS[ext],
      extension: ext,
      mimeType: 'text/plain',
      lineCount,
      byteSize,
      isBinaryEnvelope: false
    };
  }

  if (ext === 'log' || lowerName === 'messages') {
    return {
      kind: 'text',
      label: 'Log File',
      extension: ext || 'log',
      mimeType: 'text/plain',
      lineCount,
      byteSize,
      isBinaryEnvelope: false
    };
  }

  return {
    kind: 'text',
    label: ext ? `${ext.toUpperCase()} Text` : 'Plain Text',
    extension: ext,
    mimeType: 'text/plain',
    lineCount,
    byteSize,
    isBinaryEnvelope: false
  };
}

export function buildImagePreviewSource(
  filename: string,
  content: string
): { src: string | null; mimeType: string; isSvg: boolean; error?: string } {
  const ext = getFileExtension(filename);
  const trimmed = content.trim();
  const envelope = parseVfsBinaryEnvelope(content);
  const inferredMime =
    envelope.mimeType && envelope.mimeType.startsWith('image/')
      ? envelope.mimeType
      : IMAGE_EXTENSIONS[ext] || 'image/png';
  const isSvg = ext === 'svg' || inferredMime === 'image/svg+xml';

  if (!trimmed) {
    return {
      src: null,
      mimeType: inferredMime,
      isSvg,
      error: 'Image file is empty (0 bytes).'
    };
  }

  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return { src: trimmed, mimeType: inferredMime, isSvg };
  }

  if (envelope.isEnvelope) {
    if (!envelope.base64Payload) {
      return {
        src: null,
        mimeType: inferredMime,
        isSvg,
        error: 'Binary image envelope contains no Base64 payload.'
      };
    }
    const cleanB64 = envelope.base64Payload.replace(/\s+/g, '');
    return {
      src: `data:${inferredMime};base64,${cleanB64}`,
      mimeType: inferredMime,
      isSvg
    };
  }

  if (isSvg && /<svg[\s>]/i.test(trimmed)) {
    return {
      src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`,
      mimeType: 'image/svg+xml',
      isSvg: true
    };
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(compact) && compact.length >= 16) {
    return {
      src: `data:${inferredMime};base64,${compact}`,
      mimeType: inferredMime,
      isSvg
    };
  }

  return {
    src: null,
    mimeType: inferredMime,
    isSvg,
    error: 'File content is not a valid Base64 image, data URI, or SVG document.'
  };
}

export function tryFormatJson(
  content: string
): { ok: true; formatted: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(content);
    return { ok: true, formatted: JSON.stringify(parsed, null, 2) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax'
    };
  }
}

export function parseCsvRows(
  content: string,
  delimiter: ',' | '\t' = ',',
  maxRows = 100
): { headers: string[]; rows: string[][]; truncated: boolean } {
  const lines = content.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [], truncated: false };
  }

  const splitLine = (line: string): string[] => {
    if (delimiter === '\t') {
      return line.split('\t').map((cell) => cell.trim());
    }
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = splitLine(lines[0]);
  const dataLines = lines.slice(1, maxRows + 1);
  const rows = dataLines.map(splitLine);
  return {
    headers,
    rows,
    truncated: lines.length - 1 > maxRows
  };
}
