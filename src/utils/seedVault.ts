import { VFileSystem } from '../types';
import {
  ensureDirRecursive,
  savePersistedFS,
  writeNodeInMemory
} from './fs';
import { loadPersistedTerminalHistory } from './terminalHistory';
import { getSessionLog } from './sessionLog';

export const SEED_VAULT_STORAGE_KEY = 'ish_web_seed_vault';
export const DEFAULT_WALLETS_VFS_DIR = '/home/root/wallets';
const STANDARD_MNEMONIC_LENGTHS = new Set([12, 15, 18, 21, 24]);

export interface SavedSeedEntry {
  id: string;
  label: string;
  network: string;
  wordCount: number;
  encrypted: boolean;
  phrase?: string;
  ciphertext?: string;
  iv?: string;
  salt?: string;
  sourcePath?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SeedScanHit {
  id: string;
  sourceType: 'vfs' | 'terminal' | 'log';
  sourceLabel: string;
  sourcePath?: string;
  matchedPhrase?: string;
  wordCount: number;
  previewLine: string;
  matchKind: 'mnemonic-phrase' | 'labeled-seed' | 'wallet-file';
}

export function normalizeSeedPhrase(raw: string): {
  normalized: string;
  words: string[];
  wordCount: number;
  isStandardLength: boolean;
} {
  const normalized = raw
    .trim()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ');
  const words = normalized ? normalized.split(' ').filter(Boolean) : [];
  const wordCount = words.length;
  return {
    normalized,
    words,
    wordCount,
    isStandardLength: STANDARD_MNEMONIC_LENGTHS.has(wordCount)
  };
}

export function maskSeedPhrase(phrase: string): string {
  const words = phrase.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return '•••• ••••';
  return `${words[0]} ${words.slice(1, -1).map(() => '••••').join(' ')} ${words[words.length - 1]}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: 120_000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptSeedPhrase(
  phrase: string,
  passphrase: string
): Promise<{ ciphertext: string; iv: string; salt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    new TextEncoder().encode(phrase)
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt)
  };
}

export async function decryptSeedEntry(
  entry: SavedSeedEntry,
  passphrase: string
): Promise<string> {
  if (!entry.encrypted) {
    return entry.phrase || '';
  }
  if (!entry.ciphertext || !entry.iv || !entry.salt) {
    throw new Error('Encrypted entry is missing cipher metadata.');
  }
  const key = await deriveAesKey(passphrase, base64ToBytes(entry.salt));
  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(entry.iv)) },
      key,
      toArrayBuffer(base64ToBytes(entry.ciphertext))
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error('Incorrect passphrase for encrypted seed phrase.');
  }
}

function isValidSeedEntry(raw: unknown): raw is SavedSeedEntry {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.label === 'string' &&
    typeof r.network === 'string' &&
    typeof r.wordCount === 'number' &&
    typeof r.encrypted === 'boolean'
  );
}

export function loadSavedSeedEntries(): SavedSeedEntry[] {
  try {
    const raw = localStorage.getItem(SEED_VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(isValidSeedEntry);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function persistSeedEntries(entries: SavedSeedEntry[]): void {
  try {
    localStorage.setItem(SEED_VAULT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ish:seed-vault-updated', { detail: entries }));
  }
}

export async function saveSeedEntryToVault(params: {
  label: string;
  network: string;
  phrase: string;
  passphrase?: string;
  sourcePath?: string;
  notes?: string;
}): Promise<{ entries: SavedSeedEntry[]; entry: SavedSeedEntry }> {
  const { normalized, wordCount } = normalizeSeedPhrase(params.phrase);
  if (!normalized) {
    throw new Error('Seed phrase cannot be empty.');
  }

  const label = params.label.trim() || `Wallet Backup (${wordCount} words)`;
  const network = params.network.trim() || 'Multi-Chain';
  const passphrase = params.passphrase?.trim() || '';
  const now = new Date().toISOString();
  const id = `seed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  let entry: SavedSeedEntry;
  if (passphrase) {
    const enc = await encryptSeedPhrase(normalized, passphrase);
    entry = {
      id,
      label,
      network,
      wordCount,
      encrypted: true,
      ciphertext: enc.ciphertext,
      iv: enc.iv,
      salt: enc.salt,
      sourcePath: params.sourcePath?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };
  } else {
    entry = {
      id,
      label,
      network,
      wordCount,
      encrypted: false,
      phrase: normalized,
      sourcePath: params.sourcePath?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };
  }

  const existing = loadSavedSeedEntries();
  const updated = [entry, ...existing];
  persistSeedEntries(updated);
  return { entries: updated, entry };
}

export function deleteSeedEntryFromVault(id: string): SavedSeedEntry[] {
  const existing = loadSavedSeedEntries();
  const updated = existing.filter((e) => e.id !== id);
  persistSeedEntries(updated);
  return updated;
}

export function searchSeedVaultEntries(
  entries: SavedSeedEntry[],
  query: string
): SavedSeedEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((entry) => {
    const haystacks = [
      entry.label,
      entry.network,
      entry.notes || '',
      entry.sourcePath || '',
      entry.encrypted ? 'encrypted aes-gcm' : entry.phrase || '',
      `${entry.wordCount} words`
    ];
    return haystacks.some((h) => h.toLowerCase().includes(q));
  });
}

function extractSeedHitsFromText(
  text: string,
  base: {
    sourceType: 'vfs' | 'terminal' | 'log';
    sourceLabel: string;
    sourcePath?: string;
  }
): SeedScanHit[] {
  const hits: SeedScanHit[] = [];
  const seenPhrases = new Set<string>();
  const lines = text.split(/\r?\n/);

  const labeledRe =
    /(?:"?(?:seed|seed_phrase|seed phrase|mnemonic|recovery phrase|bip39)"?\s*[:=]\s*["']?)([a-z]{2,12}(?:\s+[a-z]{2,12}){5,23})["']?/gi;
  const wordRunRe = /\b([a-z]{2,12}(?:\s+[a-z]{2,12}){11,23})\b/g;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    labeledRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = labeledRe.exec(line)) !== null) {
      const { normalized, wordCount } = normalizeSeedPhrase(m[1]);
      if (wordCount >= 12 && !seenPhrases.has(normalized)) {
        seenPhrases.add(normalized);
        hits.push({
          id: `${base.sourceType}:${base.sourceLabel}:${hits.length}`,
          sourceType: base.sourceType,
          sourceLabel: base.sourceLabel,
          sourcePath: base.sourcePath,
          matchedPhrase: normalized,
          wordCount,
          previewLine: line.slice(0, 140),
          matchKind: 'labeled-seed'
        });
      }
    }

    wordRunRe.lastIndex = 0;
    while ((m = wordRunRe.exec(line)) !== null) {
      const candidate = normalizeSeedPhrase(m[1]);
      if (
        STANDARD_MNEMONIC_LENGTHS.has(candidate.wordCount) &&
        !seenPhrases.has(candidate.normalized)
      ) {
        seenPhrases.add(candidate.normalized);
        hits.push({
          id: `${base.sourceType}:${base.sourceLabel}:run:${hits.length}`,
          sourceType: base.sourceType,
          sourceLabel: base.sourceLabel,
          sourcePath: base.sourcePath,
          matchedPhrase: candidate.normalized,
          wordCount: candidate.wordCount,
          previewLine: line.slice(0, 140),
          matchKind: 'mnemonic-phrase'
        });
      }
    }
  }

  return hits;
}

/**
 * Scans the user's local Alpine VFS files, saved terminal session history,
 * and session logs for BIP-39 mnemonic phrases and wallet seed artifacts.
 */
export function scanWorkspaceForSeedPhrases(
  fs: VFileSystem,
  query = ''
): SeedScanHit[] {
  const allHits: SeedScanHit[] = [];
  const seenKeys = new Set<string>();

  const pushHit = (hit: SeedScanHit) => {
    const dedupKey = `${hit.sourceType}:${hit.sourcePath || hit.sourceLabel}:${hit.matchedPhrase || hit.previewLine}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    allHits.push(hit);
  };

  // 1. Scan VFS files
  const walletNamePattern = /(seed|mnemonic|bip39|electrum|wallet|recovery|entropy)/i;
  for (const node of Object.values(fs)) {
    if (!node || node.type !== 'file') continue;
    const content = node.content || '';
    const extracted = extractSeedHitsFromText(content, {
      sourceType: 'vfs',
      sourceLabel: node.path,
      sourcePath: node.path
    });
    for (const hit of extracted) {
      pushHit(hit);
    }

    if (extracted.length === 0 && walletNamePattern.test(node.path)) {
      const firstNonEmpty =
        content
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find(Boolean) || '(empty wallet file)';
      pushHit({
        id: `vfs-file:${node.path}`,
        sourceType: 'vfs',
        sourceLabel: node.path,
        sourcePath: node.path,
        wordCount: 0,
        previewLine: firstNonEmpty.slice(0, 140),
        matchKind: 'wallet-file'
      });
    }
  }

  // 2. Scan persisted terminal command outputs
  const history = loadPersistedTerminalHistory().items;
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (!item?.output) continue;
    const extracted = extractSeedHitsFromText(item.output, {
      sourceType: 'terminal',
      sourceLabel: `$ ${item.command}`
    });
    for (const hit of extracted) {
      pushHit(hit);
    }
  }

  // 3. Scan session log entries
  const logs = getSessionLog();
  for (let i = logs.length - 1; i >= 0; i--) {
    const entry = logs[i];
    if (!entry?.output) continue;
    const extracted = extractSeedHitsFromText(entry.output, {
      sourceType: 'log',
      sourceLabel: `log: ${entry.command}`,
      sourcePath: '/var/log/ish-session.log'
    });
    for (const hit of extracted) {
      pushHit(hit);
    }
  }

  const q = query.trim().toLowerCase();
  if (!q) return allHits;

  return allHits.filter((hit) => {
    const fields = [
      hit.sourceLabel,
      hit.sourcePath || '',
      hit.matchedPhrase || '',
      hit.previewLine
    ];
    return fields.some((f) => f.toLowerCase().includes(q));
  });
}

export function saveSeedEntryToVfsFile(
  fs: VFileSystem,
  entry: SavedSeedEntry,
  folderPath = DEFAULT_WALLETS_VFS_DIR
): { fs: VFileSystem; filePath: string; error?: string } {
  const dirRes = ensureDirRecursive(fs, folderPath, false);
  if (dirRes.error) {
    return { fs, filePath: '', error: dirRes.error };
  }

  const baseSlug =
    entry.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'wallet-seed';
  const ext = entry.encrypted ? '.seed.enc.json' : '.seed.txt';
  let slug = baseSlug;
  let filePath = `${folderPath}/${slug}${ext}`;
  const candidateExisting = dirRes.fs[filePath];
  if (candidateExisting && candidateExisting.type === 'file') {
    const existingText = candidateExisting.content || '';
    const sameEntry = existingText.includes(entry.id);
    if (!sameEntry) {
      const shortId = entry.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'backup';
      slug = `${baseSlug}-${shortId}`;
      filePath = `${folderPath}/${slug}${ext}`;
    }
  }
  const now = new Date().toISOString();

  const fileContent = entry.encrypted
    ? JSON.stringify(
        {
          entryId: entry.id,
          label: entry.label,
          network: entry.network,
          wordCount: entry.wordCount,
          cipher: 'AES-256-GCM (PBKDF2-HMAC-SHA256)',
          ciphertext: entry.ciphertext,
          iv: entry.iv,
          salt: entry.salt,
          savedAt: now
        },
        null,
        2
      ) + '\n'
    : [
        `# iSH Wallet Seed Backup`,
        `Entry ID  : ${entry.id}`,
        `Label     : ${entry.label}`,
        `Network   : ${entry.network}`,
        `Words     : ${entry.wordCount}`,
        `Saved At  : ${now}`,
        ``,
        `Seed Phrase:`,
        `${entry.phrase || ''}`,
        entry.notes ? `\nNotes:\n${entry.notes}` : ''
      ]
        .filter(Boolean)
        .join('\n') + '\n';

  const existing = dirRes.fs[filePath];
  const nextFs = writeNodeInMemory(dirRes.fs, filePath, {
    name: `${slug}${ext}`,
    type: 'file',
    content: fileContent,
    parentPath: folderPath,
    path: filePath,
    size: fileContent.length,
    createdAt: existing?.createdAt || now,
    modifiedAt: now
  });

  const saved = savePersistedFS(nextFs);
  if (!saved.ok) {
    return { fs, filePath, error: saved.error };
  }
  return { fs: nextFs, filePath };
}

export function downloadSeedBackupFile(entry: SavedSeedEntry): string {
  const slug =
    entry.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'wallet-seed';
  const filename = entry.encrypted ? `${slug}.seed.enc.json` : `${slug}.seed.txt`;
  const body = entry.encrypted
    ? JSON.stringify(
        {
          label: entry.label,
          network: entry.network,
          wordCount: entry.wordCount,
          cipher: 'AES-256-GCM (PBKDF2-HMAC-SHA256)',
          ciphertext: entry.ciphertext,
          iv: entry.iv,
          salt: entry.salt,
          exportedAt: new Date().toISOString()
        },
        null,
        2
      )
    : [
        `Label: ${entry.label}`,
        `Network: ${entry.network}`,
        `Words: ${entry.wordCount}`,
        `Created: ${entry.createdAt}`,
        '',
        entry.phrase || '',
        entry.notes ? `\nNotes: ${entry.notes}` : ''
      ].join('\n');

  const blob = new Blob([body], {
    type: entry.encrypted ? 'application/json' : 'text/plain;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
