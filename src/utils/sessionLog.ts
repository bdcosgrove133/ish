import { VFileSystem, VNode } from '../types';

export interface SessionLogEntry {
  id: string;
  isoTimestamp: string;
  displayTime: string;
  cwd: string;
  command: string;
  output: string;
  isError?: boolean;
  mode?: 'shell' | 'python' | 'js' | 'system';
}

const SESSION_LOG_STORAGE_KEY = 'ish_web_session_log';
const MAX_LOG_ENTRIES = 500;
export const SESSION_LOG_VFS_PATH = '/var/log/ish-session.log';

let memoryLog: SessionLogEntry[] | null = null;

function createInitialBootEntry(): SessionLogEntry {
  const now = new Date();
  return {
    id: `boot-${now.getTime()}`,
    isoTimestamp: now.toISOString(),
    displayTime: now.toLocaleTimeString(),
    cwd: '/',
    command: 'system_boot',
    output: `iSH Web Terminal v1.0.0 (Alpine Linux 3.19.1)
Type "help" for a list of available commands.
Running startup package maintenance: apk update && apk upgrade`,
    mode: 'system'
  };
}

export function getSessionLog(): SessionLogEntry[] {
  if (memoryLog) return memoryLog;
  try {
    const raw = localStorage.getItem(SESSION_LOG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryLog = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const initial = [createInitialBootEntry()];
  memoryLog = initial;
  try {
    localStorage.setItem(SESSION_LOG_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

export function appendSessionLogEntry(
  entry: Omit<SessionLogEntry, 'id' | 'isoTimestamp'> & { isoTimestamp?: string }
): SessionLogEntry[] {
  const current = getSessionLog();
  const now = new Date();
  const nextEntry: SessionLogEntry = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    isoTimestamp: entry.isoTimestamp || now.toISOString(),
    displayTime: entry.displayTime || now.toLocaleTimeString(),
    cwd: entry.cwd,
    command: entry.command,
    output: entry.output,
    isError: entry.isError,
    mode: entry.mode || 'shell'
  };

  const updated = [...current, nextEntry].slice(-MAX_LOG_ENTRIES);
  memoryLog = updated;
  try {
    localStorage.setItem(SESSION_LOG_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent('ish:session-log-updated', { detail: updated }));
  return updated;
}

export function clearSessionLog(): SessionLogEntry[] {
  const reset = [createInitialBootEntry()];
  memoryLog = reset;
  try {
    localStorage.setItem(SESSION_LOG_STORAGE_KEY, JSON.stringify(reset));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('ish:session-log-updated', { detail: reset }));
  return reset;
}

export function formatSessionLogText(entries: SessionLogEntry[], exportTimestamp?: string): string {
  const lastUpdated = entries[entries.length - 1]?.isoTimestamp || 'N/A';
  const header = [
    '========================================================================',
    '  iSH Web Terminal — Session Command & Result Log (.log)',
    `  Last Recorded: ${exportTimestamp || lastUpdated}`,
    `  Total Recorded Commands: ${entries.length}`,
    '========================================================================',
    ''
  ].join('\n');

  const body = entries
    .map((entry, idx) => {
      const promptPrefix =
        entry.mode === 'python'
          ? 'python >>>'
          : entry.mode === 'js'
          ? 'node >'
          : entry.mode === 'system'
          ? '[BOOT]'
          : `ish-alpine:${entry.cwd}#`;
      const errTag = entry.isError ? ' [ERROR]' : '';
      const headerLine = `[${entry.isoTimestamp}] (#${idx + 1})${errTag} ${promptPrefix} ${entry.command}`;
      const outputBlock = entry.output && entry.output.length > 0 ? entry.output.trimEnd() : '(no output)';
      return `${headerLine}\n${outputBlock}\n------------------------------------------------------------------------`;
    })
    .join('\n\n');

  return `${header}\n${body}\n`;
}

export function syncSessionLogToFs(fs: VFileSystem, formattedLog: string): VFileSystem {
  const logDir = fs['/var/log'];
  if (!logDir || logDir.type !== 'dir') {
    return fs;
  }

  const nowIso = new Date().toISOString();
  const existingFile = fs[SESSION_LOG_VFS_PATH];
  const logNode: VNode = {
    name: 'ish-session.log',
    type: 'file',
    content: formattedLog,
    parentPath: '/var/log',
    path: SESSION_LOG_VFS_PATH,
    size: formattedLog.length,
    createdAt: existingFile?.createdAt || nowIso,
    modifiedAt: nowIso
  };

  const nextFs: VFileSystem = {
    ...fs,
    [SESSION_LOG_VFS_PATH]: logNode
  };

  if (logDir.children && !logDir.children.includes('ish-session.log')) {
    nextFs['/var/log'] = {
      ...logDir,
      children: [...logDir.children, 'ish-session.log'],
      modifiedAt: nowIso
    };
  }

  return nextFs;
}

export function downloadSessionLogFile(entries: SessionLogEntry[]): string {
  const logText = formatSessionLogText(entries);
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');
  const filename = `ish-session-${stamp}.log`;

  const blob = new Blob([logText], { type: 'text/plain;charset=utf-8' });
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

export interface ExportedSessionLogResult {
  ok: boolean;
  filename: string;
  bytes: number;
  sourcePath: string;
  usedFallback: boolean;
  error?: string;
}

export function exportSessionLogFromVfs(fs: VFileSystem): ExportedSessionLogResult {
  const node = fs[SESSION_LOG_VFS_PATH];
  const hasVfsLog = Boolean(node && node.type === 'file' && typeof node.content === 'string' && node.content.length > 0);
  const content = hasVfsLog
    ? (node!.content as string)
    : formatSessionLogText(getSessionLog());

  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');
  const filename = `ish-session-${stamp}.txt`;

  try {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    return {
      ok: true,
      filename,
      bytes: blob.size,
      sourcePath: SESSION_LOG_VFS_PATH,
      usedFallback: !hasVfsLog
    };
  } catch (err) {
    return {
      ok: false,
      filename,
      bytes: 0,
      sourcePath: SESSION_LOG_VFS_PATH,
      usedFallback: !hasVfsLog,
      error: err instanceof Error ? err.message : 'Unable to export session log.'
    };
  }
}
