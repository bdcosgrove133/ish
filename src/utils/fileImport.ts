import { VFileSystem } from '../types';
import {
  ImportConflictPolicy,
  importFileIntoFs,
  savePersistedFS
} from './fs';

export const MAX_VFS_RECOMMENDED_BYTES = 4.5 * 1024 * 1024;
export const MAX_SINGLE_IMPORT_BYTES = 2 * 1024 * 1024;

export interface StagedImportFile {
  id: string;
  name: string;
  relativePath: string;
  content: string;
  size: number;
  isBinary: boolean;
  source: 'file' | 'folder' | 'paste' | 'url';
  mimeType?: string;
}

export interface ImportedFileSummary {
  path: string;
  name: string;
  size: number;
  isBinary: boolean;
  action: 'created' | 'overwritten' | 'renamed';
}

export interface ImportBatchResult {
  nextFs: VFileSystem;
  imported: ImportedFileSummary[];
  skipped: string[];
  errors: { name: string; error: string }[];
}

interface FsEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
}

interface FsFileEntryLike extends FsEntryLike {
  file: (success: (file: File) => void, err?: (error: DOMException) => void) => void;
}

interface FsDirectoryReaderLike {
  readEntries: (
    success: (entries: FsEntryLike[]) => void,
    err?: (error: DOMException) => void
  ) => void;
}

interface FsDirectoryEntryLike extends FsEntryLike {
  createReader: () => FsDirectoryReaderLike;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function isLikelyBinaryBytes(bytes: Uint8Array, fileName: string): boolean {
  const binaryExts = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tar|bz2|xz|7z|wasm|elf|bin|exe|so|o|a|sqlite|db|mp3|mp4|woff2?)$/i;
  if (binaryExts.test(fileName)) return true;

  const inspectLen = Math.min(bytes.length, 4096);
  if (inspectLen === 0) return false;

  let nonPrintable = 0;
  for (let i = 0; i < inspectLen; i++) {
    const b = bytes[i];
    if (b === 0) return true; // NULL byte reliably indicates binary
    if (b < 7 || (b > 14 && b < 32)) {
      nonPrintable++;
    }
  }
  return nonPrintable / inspectLen > 0.15;
}

export async function readSingleBrowserFile(
  file: File,
  relativePathOverride?: string
): Promise<StagedImportFile> {
  const relPath = (
    relativePathOverride ||
    (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
    file.name
  )
    .replace(/^\/+/, '')
    .replace(/\\/g, '/');

  if (file.size > MAX_SINGLE_IMPORT_BYTES) {
    throw new Error(
      `'${file.name}' is ${formatByteSize(file.size)}, exceeding the ${formatByteSize(
        MAX_SINGLE_IMPORT_BYTES
      )} per-file VFS limit.`
    );
  }

  const buffer = await file.arrayBuffer();
  const uint8 = new Uint8Array(buffer);
  const binaryDetected = isLikelyBinaryBytes(uint8, file.name);

  let content = '';
  if (binaryDetected) {
    const b64 = arrayBufferToBase64(buffer);
    content = `# iSH-VFS Base64 Encoded Binary\n# original-name: ${file.name}\n# mime: ${
      file.type || 'application/octet-stream'
    }\n# size: ${file.size} bytes\n${b64}\n`;
  } else {
    content = new TextDecoder('utf-8', { fatal: false }).decode(uint8);
  }

  const isFolderItem = relPath.includes('/');

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: file.name,
    relativePath: relPath,
    content,
    size: file.size,
    isBinary: binaryDetected,
    source: isFolderItem ? 'folder' : 'file',
    mimeType: file.type || undefined
  };
}

export async function readBrowserFileList(
  fileList: FileList | File[]
): Promise<{ staged: StagedImportFile[]; errors: { name: string; error: string }[] }> {
  const files = Array.from(fileList);
  const staged: StagedImportFile[] = [];
  const errors: { name: string; error: string }[] = [];

  for (const file of files) {
    try {
      const item = await readSingleBrowserFile(file);
      staged.push(item);
    } catch (err) {
      errors.push({
        name: file.name,
        error: err instanceof Error ? err.message : 'Failed to read file'
      });
    }
  }

  return { staged, errors };
}

function readAllDirectoryEntries(reader: FsDirectoryReaderLike): Promise<FsEntryLike[]> {
  return new Promise((resolve, reject) => {
    const results: FsEntryLike[] = [];
    const readBatch = () => {
      reader.readEntries(
        (entries) => {
          if (entries.length === 0) {
            resolve(results);
          } else {
            results.push(...entries);
            readBatch();
          }
        },
        (err) => reject(err)
      );
    };
    readBatch();
  });
}

async function traverseEntry(
  entry: FsEntryLike,
  prefixPath: string,
  out: { file: File; relativePath: string }[]
): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FsFileEntryLike;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    const rel = prefixPath ? `${prefixPath}/${file.name}` : file.name;
    out.push({ file, relativePath: rel });
  } else if (entry.isDirectory) {
    const dirEntry = entry as FsDirectoryEntryLike;
    const reader = dirEntry.createReader();
    const childEntries = await readAllDirectoryEntries(reader);
    const nextPrefix = prefixPath ? `${prefixPath}/${entry.name}` : entry.name;
    for (const child of childEntries) {
      await traverseEntry(child, nextPrefix, out);
    }
  }
}

export async function readDataTransferFiles(
  dataTransfer: DataTransfer
): Promise<{ staged: StagedImportFile[]; errors: { name: string; error: string }[] }> {
  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const collected: { file: File; relativePath: string }[] = [];
  const errors: { name: string; error: string }[] = [];

  let usedEntries = false;
  if (items.length > 0) {
    const entryFn = (items[0] as DataTransferItem & { webkitGetAsEntry?: () => FsEntryLike | null })
      .webkitGetAsEntry;

    if (typeof entryFn === 'function') {
      const topEntries: FsEntryLike[] = [];
      for (const item of items) {
        if (item.kind !== 'file') continue;
        const entry = (
          item as DataTransferItem & { webkitGetAsEntry?: () => FsEntryLike | null }
        ).webkitGetAsEntry?.();
        if (entry) topEntries.push(entry);
      }

      if (topEntries.length > 0) {
        usedEntries = true;
        for (const entry of topEntries) {
          try {
            await traverseEntry(entry, '', collected);
          } catch (err) {
            errors.push({
              name: entry.name || 'dropped-item',
              error: err instanceof Error ? err.message : 'Could not inspect dropped entry'
            });
          }
        }
      }
    }
  }

  if (!usedEntries && dataTransfer.files) {
    for (const file of Array.from(dataTransfer.files)) {
      const rel =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      collected.push({ file, relativePath: rel });
    }
  }

  const staged: StagedImportFile[] = [];
  for (const { file, relativePath } of collected) {
    try {
      const item = await readSingleBrowserFile(file, relativePath);
      staged.push(item);
    } catch (err) {
      errors.push({
        name: relativePath,
        error: err instanceof Error ? err.message : 'Failed to read dropped file'
      });
    }
  }

  return { staged, errors };
}

export function importBatchIntoFs(
  fs: VFileSystem,
  destDir: string,
  stagedFiles: StagedImportFile[],
  conflictPolicy: ImportConflictPolicy = 'overwrite'
): ImportBatchResult {
  let workingFs = { ...fs };
  const imported: ImportedFileSummary[] = [];
  const skipped: string[] = [];
  const errors: { name: string; error: string }[] = [];

  for (const item of stagedFiles) {
    const res = importFileIntoFs(
      workingFs,
      destDir,
      item.relativePath,
      item.content,
      conflictPolicy,
      false
    );

    if (res.action === 'error') {
      errors.push({ name: item.relativePath, error: res.error || 'Import failed' });
      continue;
    }

    if (res.action === 'skipped') {
      skipped.push(res.path || item.relativePath);
      continue;
    }

    workingFs = res.fs;
    imported.push({
      path: res.path || item.relativePath,
      name: res.name || item.name,
      size: item.size,
      isBinary: item.isBinary,
      action: res.action
    });
  }

  if (imported.length > 0) {
    const saved = savePersistedFS(workingFs);
    if (!saved.ok) {
      return {
        nextFs: fs,
        imported: [],
        skipped,
        errors: [
          ...errors,
          { name: 'VFS Storage', error: saved.error || 'Browser localStorage limit exceeded' }
        ]
      };
    }
  }

  return { nextFs: workingFs, imported, skipped, errors };
}

export function inferFilenameFromText(text: string): string {
  const sample = text.trim();
  if (!sample) return 'imported.txt';

  if (
    (sample.startsWith('{') && sample.endsWith('}')) ||
    (sample.startsWith('[') && sample.endsWith(']'))
  ) {
    try {
      JSON.parse(sample);
      return 'data.json';
    } catch {
      // not valid json
    }
  }

  if (/^#!\/.*python/i.test(sample) || /^(import |from \w+ import |def \w+\()/m.test(sample)) {
    return 'script.py';
  }
  if (/^#!\/.*(sh|bash|zsh)/i.test(sample) || /^(export \w+=|apk add )/m.test(sample)) {
    return 'script.sh';
  }
  if (/^#include\s+<|int\s+main\s*\(/m.test(sample)) {
    return 'main.c';
  }
  if (/pragma solidity|contract\s+\w+/i.test(sample)) {
    return 'Contract.sol';
  }
  if (/-----BEGIN [A-Z ]+KEY-----/.test(sample)) {
    return 'key.pem';
  }
  if (/^<!DOCTYPE html|<html[\s>]/i.test(sample)) {
    return 'index.html';
  }
  if (/^#\s+.+/m.test(sample)) {
    return 'notes.md';
  }
  if (/^[A-Z0-9_]+=.+$/m.test(sample) && !sample.includes(' ')) {
    return '.env';
  }
  return 'imported.txt';
}

export function normalizeUrlForRawFetch(rawInput: string): {
  fetchUrl: string;
  suggestedName: string;
} {
  let clean = rawInput.trim();
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }

  let fetchUrl = clean;
  // Convert standard GitHub blob links -> raw.githubusercontent.com so browsers fetch plain source text
  const ghBlobMatch = clean.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i
  );
  if (ghBlobMatch) {
    const [, owner, repo, branch, filePath] = ghBlobMatch;
    fetchUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
  }

  // Convert GitHub Gist page URL -> raw
  const gistMatch = clean.match(/^https?:\/\/gist\.github\.com\/([^/]+)\/([a-f0-9]+)$/i);
  if (gistMatch) {
    const [, user, id] = gistMatch;
    fetchUrl = `https://gist.githubusercontent.com/${user}/${id}/raw`;
  }

  let suggestedName = 'downloaded.txt';
  try {
    const u = new URL(fetchUrl);
    const lastSeg = u.pathname.split('/').filter(Boolean).pop();
    if (lastSeg && lastSeg !== 'raw') {
      suggestedName = decodeURIComponent(lastSeg);
    }
  } catch {
    // ignore URL parsing error
  }

  return { fetchUrl, suggestedName };
}

export async function fetchUrlAsStagedFile(urlInput: string): Promise<StagedImportFile> {
  const { fetchUrl, suggestedName } = normalizeUrlForRawFetch(urlInput);

  let response: Response;
  try {
    response = await fetch(fetchUrl, { method: 'GET' });
  } catch {
    throw new Error(
      `Network or CORS blocked direct browser fetch from "${fetchUrl}". Copy the raw text and use the Paste tab or drop a local file instead.`
    );
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText} while fetching ${fetchUrl}`);
  }

  const text = await response.text();
  if (text.length > MAX_SINGLE_IMPORT_BYTES) {
    throw new Error(
      `Remote file is ${formatByteSize(text.length)}, exceeding the ${formatByteSize(
        MAX_SINGLE_IMPORT_BYTES
      )} per-file limit.`
    );
  }

  const finalName =
    suggestedName === 'downloaded.txt' ? inferFilenameFromText(text) : suggestedName;

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: finalName,
    relativePath: finalName,
    content: text,
    size: text.length,
    isBinary: false,
    source: 'url',
    mimeType: response.headers.get('content-type') || undefined
  };
}
