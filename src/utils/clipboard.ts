export interface TransferEntry {
  text: string;
  label: string;
  timestamp: string;
}

const BUFFER_STORAGE_KEY = 'ish_web_transfer_buffer';
const HISTORY_STORAGE_KEY = 'ish_web_transfer_history';

let memoryBuffer: TransferEntry | null = null;

export function getTransferBuffer(): TransferEntry | null {
  if (memoryBuffer) return memoryBuffer;
  try {
    const raw = localStorage.getItem(BUFFER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TransferEntry;
      if (parsed && typeof parsed.text === 'string') {
        memoryBuffer = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function getTransferHistory(): TransferEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveToTransferBuffer(text: string, label = 'Data snippet'): TransferEntry {
  const entry: TransferEntry = {
    text,
    label,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  };
  memoryBuffer = entry;

  try {
    localStorage.setItem(BUFFER_STORAGE_KEY, JSON.stringify(entry));
    const existing = getTransferHistory().filter(item => item.text !== text);
    const updated = [entry, ...existing].slice(0, 8);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }

  window.dispatchEvent(new CustomEvent('ish:transfer-buffer-updated', { detail: entry }));
  return entry;
}

export function clearTransferHistory(): void {
  memoryBuffer = null;
  try {
    localStorage.removeItem(BUFFER_STORAGE_KEY);
    localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('ish:transfer-buffer-updated', { detail: null }));
}

export async function copyDataToClipboard(text: string, label = 'Copied data'): Promise<boolean> {
  if (!text) return false;

  saveToTransferBuffer(text, label);

  // Primary modern Clipboard API
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  // Legacy textarea fallback for sandboxed iframes / older mobile WebViews
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return true; // Saved to internal transfer buffer at minimum
  }
}

export async function readDataFromClipboard(): Promise<{
  text: string | null;
  source: 'system' | 'buffer' | 'needs-manual';
}> {
  if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
    try {
      const systemText = await navigator.clipboard.readText();
      if (systemText && systemText.length > 0) {
        saveToTransferBuffer(systemText, 'System Clipboard');
        return { text: systemText, source: 'system' };
      }
    } catch {
      // Blocked by iframe permissions or OS gesture restriction; fall back to internal buffer
    }
  }

  const buffered = getTransferBuffer();
  if (buffered && buffered.text.length > 0) {
    return { text: buffered.text, source: 'buffer' };
  }

  return { text: null, source: 'needs-manual' };
}
