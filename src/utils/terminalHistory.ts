import { HistoryItem } from '../types';

export const TERMINAL_HISTORY_STORAGE_KEY = 'ish_web_terminal_history';
export const CMD_HISTORY_STORAGE_KEY = 'ish_web_cmd_history';
const MAX_STORED_HISTORY_ITEMS = 400;

export function createDefaultBootHistoryItem(): HistoryItem {
  return {
    command: 'system_boot',
    output: `iSH Web Terminal v1.0.0 (Alpine Linux 3.19.1)
Type "help" for a list of available commands.
Running startup package maintenance: apk update && apk upgrade
`,
    cwd: '/',
    timestamp: new Date().toLocaleTimeString()
  };
}

function isValidHistoryItem(raw: unknown): raw is HistoryItem {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  return (
    typeof candidate.command === 'string' &&
    typeof candidate.output === 'string' &&
    typeof candidate.cwd === 'string' &&
    typeof candidate.timestamp === 'string'
  );
}

export function loadPersistedTerminalHistory(): {
  items: HistoryItem[];
  wasRestored: boolean;
} {
  try {
    const raw = localStorage.getItem(TERMINAL_HISTORY_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const sanitized = parsed.filter(isValidHistoryItem);
        return { items: sanitized, wasRestored: true };
      }
    }
  } catch {
    // Fall back to fresh boot item on parse/storage errors
  }

  return {
    items: [createDefaultBootHistoryItem()],
    wasRestored: false
  };
}

export function savePersistedTerminalHistory(items: HistoryItem[]): {
  count: number;
  bytes: number;
} {
  const trimmed = items.slice(-MAX_STORED_HISTORY_ITEMS);
  let payload = JSON.stringify(trimmed);

  try {
    localStorage.setItem(TERMINAL_HISTORY_STORAGE_KEY, payload);
  } catch {
    // Handle storage quota limits by saving a smaller recent tail
    try {
      const smaller = trimmed.slice(-100);
      payload = JSON.stringify(smaller);
      localStorage.setItem(TERMINAL_HISTORY_STORAGE_KEY, payload);
      window.dispatchEvent(
        new CustomEvent('ish:terminal-history-updated', {
          detail: { count: smaller.length, bytes: payload.length }
        })
      );
      return { count: smaller.length, bytes: payload.length };
    } catch {
      return { count: trimmed.length, bytes: payload.length };
    }
  }

  window.dispatchEvent(
    new CustomEvent('ish:terminal-history-updated', {
      detail: { count: trimmed.length, bytes: payload.length }
    })
  );
  return { count: trimmed.length, bytes: payload.length };
}

export interface TerminalHistoryStats {
  entryCount: number;
  storageBytes: number;
  commandRecallCount: number;
  storageKey: string;
}

export function getTerminalHistoryStats(): TerminalHistoryStats {
  let entryCount = 0;
  let storageBytes = 0;
  let commandRecallCount = 0;

  try {
    const rawHistory = localStorage.getItem(TERMINAL_HISTORY_STORAGE_KEY);
    if (rawHistory !== null) {
      storageBytes = rawHistory.length;
      const parsed = JSON.parse(rawHistory);
      if (Array.isArray(parsed)) {
        entryCount = parsed.length;
      }
    }
  } catch {}

  try {
    const rawCmds = localStorage.getItem(CMD_HISTORY_STORAGE_KEY);
    if (rawCmds !== null) {
      const parsedCmds = JSON.parse(rawCmds);
      if (Array.isArray(parsedCmds)) {
        commandRecallCount = parsedCmds.length;
      }
    }
  } catch {}

  return {
    entryCount,
    storageBytes,
    commandRecallCount,
    storageKey: TERMINAL_HISTORY_STORAGE_KEY
  };
}

export function clearPersistedTerminalHistory(options?: {
  clearCommandRecall?: boolean;
}): void {
  const clearCommandRecall = Boolean(options?.clearCommandRecall);
  try {
    localStorage.setItem(TERMINAL_HISTORY_STORAGE_KEY, '[]');
    if (clearCommandRecall) {
      localStorage.setItem(CMD_HISTORY_STORAGE_KEY, '[]');
    }
  } catch {}

  window.dispatchEvent(
    new CustomEvent('ish:terminal-history-cleared', {
      detail: { clearCommandRecall }
    })
  );
  window.dispatchEvent(
    new CustomEvent('ish:terminal-history-updated', {
      detail: { count: 0, bytes: 2 }
    })
  );
}
