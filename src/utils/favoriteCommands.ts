export interface FavoriteCommand {
  id: string;
  name: string;
  command: string;
  category: 'custom' | 'hacking' | 'cryptography' | 'cryptocurrency';
  createdAt: string;
}

export const FAVORITE_COMMANDS_STORAGE_KEY = 'ish_web_favorite_commands';

const DEFAULT_FAVORITE_COMMANDS: FavoriteCommand[] = [
  {
    id: 'fav-default-recon',
    name: 'Quick Host Recon',
    command: 'nmap -sT -Pn --top-ports 20 scanme.nmap.org && whois scanme.nmap.org',
    category: 'hacking',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'fav-default-ecdsa',
    name: 'ECDSA Nonce Self-Test',
    command: 'python3 rsz_scan.py --self-test',
    category: 'cryptography',
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'fav-default-sys',
    name: 'Environment & Process Snapshot',
    command: 'uname -a\ncat /etc/alpine-release\nps',
    category: 'custom',
    createdAt: '2026-01-01T00:00:00.000Z'
  }
];

function isValidFavorite(raw: unknown): raw is FavoriteCommand {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.command === 'string'
  );
}

export function loadFavoriteCommands(): FavoriteCommand[] {
  try {
    const raw = localStorage.getItem(FAVORITE_COMMANDS_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(isValidFavorite).map(item => ({
          ...item,
          category: item.category || 'custom',
          createdAt: item.createdAt || new Date().toISOString()
        }));
      }
    }
  } catch {
    // ignore storage errors
  }

  const seeded = DEFAULT_FAVORITE_COMMANDS.map(item => ({ ...item }));
  saveFavoriteCommands(seeded);
  return seeded;
}

export function saveFavoriteCommands(items: FavoriteCommand[]): void {
  try {
    localStorage.setItem(FAVORITE_COMMANDS_STORAGE_KEY, JSON.stringify(items));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ish:favorites-updated', { detail: items }));
  }
}

export function addFavoriteCommand(input: {
  name: string;
  command: string;
  category?: FavoriteCommand['category'];
}): FavoriteCommand[] {
  const current = loadFavoriteCommands();
  const cleanName = input.name.trim() || input.command.trim().split('\n')[0].slice(0, 40);
  const cleanCommand = input.command.trim();
  if (!cleanCommand) return current;

  const next: FavoriteCommand = {
    id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    command: cleanCommand,
    category: input.category || 'custom',
    createdAt: new Date().toISOString()
  };

  const updated = [next, ...current];
  saveFavoriteCommands(updated);
  return updated;
}

export function updateFavoriteCommand(
  id: string,
  patch: Partial<Pick<FavoriteCommand, 'name' | 'command' | 'category'>>
): FavoriteCommand[] {
  const current = loadFavoriteCommands();
  const updated = current.map(item => {
    if (item.id !== id) return item;
    const nextCmd = patch.command !== undefined ? patch.command.trim() : item.command;
    const nextName =
      patch.name !== undefined
        ? patch.name.trim() || nextCmd.split('\n')[0].slice(0, 40)
        : item.name;
    return {
      ...item,
      name: nextName,
      command: nextCmd || item.command,
      category: patch.category || item.category
    };
  });
  saveFavoriteCommands(updated);
  return updated;
}

export function removeFavoriteCommand(id: string): FavoriteCommand[] {
  const current = loadFavoriteCommands();
  const updated = current.filter(item => item.id !== id);
  saveFavoriteCommands(updated);
  return updated;
}

export function isCommandFavorited(items: FavoriteCommand[], command: string): boolean {
  const normalized = command.trim();
  return items.some(item => item.command.trim() === normalized);
}

/**
 * Normalizes single-line, backslash-continued, or multi-line scripts into a
 * runnable command sequence for `parseAndExecuteCommand`.
 */
export function formatFavoriteCommandForExec(rawCommand: string): string {
  const trimmed = rawCommand.trim();
  if (!trimmed) return '';

  // Collapse POSIX backslash line continuations first
  const collapsed = trimmed.replace(/\\\r?\n\s*/g, ' ');
  const lines = collapsed
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0 && !line.startsWith('#'));

  if (lines.length <= 1) {
    return lines[0] || '';
  }

  return lines.join(' ; ');
}
