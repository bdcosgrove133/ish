import { VFileSystem } from '../types';
import {
  DEFAULT_ZSHRC_CONTENT,
  ensureDirRecursive,
  getNode,
  resolveAbsolutePath,
  savePersistedFS,
  writeNodeInMemory
} from './fs';
import { BUNDLE_ALIASES } from './bundles';

export const DEFAULT_ZSHRC_PATH = '/home/root/.zshrc';
export const FALLBACK_ZSHRC_PATH = '/root/.zshrc';
const ZSHRC_SEEDED_KEY = 'ish_web_zshrc_seeded';

export const DEFAULT_SHELL_ENV: Record<string, string> = {
  USER: 'root',
  HOST: 'ish-alpine',
  HOME: '/home/root',
  SHELL: '/bin/zsh',
  EDITOR: 'nano',
  PATH: '/usr/local/bin:/usr/bin:/bin',
  PROMPT: '%n@%m:%~# '
};

export interface ZshrcCommandOutcome {
  output: string;
  isError?: boolean;
  newCwd?: string;
  newFs?: VFileSystem;
  isClear?: boolean;
  newEnv?: Record<string, string>;
  expandedCommand?: string;
}

export type ZshrcCommandRunner = (
  cmdStr: string,
  cwd: string,
  fs: VFileSystem,
  installedPackages: string[],
  env: Record<string, string>
) => ZshrcCommandOutcome;

export interface ZshrcExecutionResult {
  found: boolean;
  path: string;
  env: Record<string, string>;
  shellOptions: string[];
  fs: VFileSystem;
  cwd: string;
  outputs: string[];
  hasErrors: boolean;
  executedCount: number;
  addedPackages: string[];
  removedPackages: string[];
}

export function ensureZshrcFile(
  fs: VFileSystem,
  forceReset = false
): { fs: VFileSystem; changed: boolean } {
  if (!fs['/']) {
    return { fs, changed: false };
  }

  const existing = fs[DEFAULT_ZSHRC_PATH];
  if (existing && !forceReset) {
    return { fs, changed: false };
  }

  // Only auto-seed once for upgraded localStorage VFS instances unless forced
  if (!forceReset) {
    try {
      if (localStorage.getItem(ZSHRC_SEEDED_KEY) === '1') {
        return { fs, changed: false };
      }
    } catch {}
  }

  const dirRes = ensureDirRecursive(fs, '/home/root', false);
  if (dirRes.error) {
    return { fs, changed: false };
  }

  const now = new Date().toISOString();
  const nextFs = writeNodeInMemory(dirRes.fs, DEFAULT_ZSHRC_PATH, {
    name: '.zshrc',
    type: 'file',
    content: DEFAULT_ZSHRC_CONTENT,
    parentPath: '/home/root',
    path: DEFAULT_ZSHRC_PATH,
    size: DEFAULT_ZSHRC_CONTENT.length,
    createdAt: existing?.createdAt || now,
    modifiedAt: now
  });

  savePersistedFS(nextFs);
  try {
    localStorage.setItem(ZSHRC_SEEDED_KEY, '1');
  } catch {}
  return { fs: nextFs, changed: true };
}

/**
 * Strips inline comments outside single and double quotes.
 */
function stripComments(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i).trim();
      }
    }
  }
  return line.trim();
}

/**
 * Expands $VAR and ${VAR} references outside single quotes using active shell env.
 */
export function expandShellVariables(input: string, env: Record<string, string>): string {
  let out = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      out += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      out += ch;
      continue;
    }

    if (ch === '$' && !inSingle) {
      // ${VAR}
      if (input[i + 1] === '{') {
        const closeIdx = input.indexOf('}', i + 2);
        if (closeIdx !== -1) {
          const varName = input.slice(i + 2, closeIdx).trim();
          if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(varName)) {
            out += env[varName] ?? '';
            i = closeIdx;
            continue;
          }
        }
      }
      // $VAR
      const rest = input.slice(i + 1);
      const match = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)/);
      if (match) {
        out += env[match[1]] ?? '';
        i += match[1].length;
        continue;
      }
    }

    out += ch;
  }

  return out;
}

function unquoteShellValue(raw: string, env: Record<string, string>): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    const inner = trimmed.slice(1, -1).replace(/\\"/g, '"');
    return expandShellVariables(inner, env);
  }
  return expandShellVariables(trimmed, env);
}

/**
 * Splits a shell script into logical executable statements, handling
 * backslash line continuations, comments, and multi-line function blocks.
 */
function parseZshrcStatements(content: string): string[] {
  const rawLines = content.split(/\r?\n/);
  const logicalLines: string[] = [];
  let buffer = '';

  for (const raw of rawLines) {
    const line = raw.replace(/\s+$/, '');
    if (line.endsWith('\\')) {
      buffer += line.slice(0, -1) + ' ';
      continue;
    }
    const combined = (buffer + line).trim();
    buffer = '';
    if (combined) {
      logicalLines.push(combined);
    }
  }
  if (buffer.trim()) {
    logicalLines.push(buffer.trim());
  }

  const statements: string[] = [];
  let blockBuffer: string[] | null = null;

  for (const rawLine of logicalLines) {
    const cleaned = stripComments(rawLine);
    if (!cleaned) continue;

    if (blockBuffer) {
      blockBuffer.push(cleaned);
      if (cleaned === '}' || cleaned === '};') {
        // Multi-line function blocks in .zshrc are parsed as snippets; skip inline execution
        blockBuffer = null;
      }
      continue;
    }

    // Opening of a multi-line function block: `foo() {`
    if (/^(?:function\s+)?[A-Za-z_][A-Za-z0-9_-]*\s*(?:\(\s*\))?\s*\{\s*$/.test(cleaned)) {
      blockBuffer = [cleaned];
      continue;
    }

    // Single-line function definition: `foo() { ...; }` — skip execution on startup (handled by snippets)
    if (/^(?:function\s+)?[A-Za-z_][A-Za-z0-9_-]*\s*(?:\(\s*\))?\s*\{.*\}$/.test(cleaned)) {
      continue;
    }

    statements.push(cleaned);
  }

  return statements;
}

export function resolveHomeZshrcPath(fs: VFileSystem, customPath?: string, cwd = '/home/root'): string | null {
  if (customPath) {
    const expanded =
      customPath === '~'
        ? '/home/root'
        : customPath.startsWith('~/')
        ? `/home/root/${customPath.slice(2)}`
        : customPath;
    const abs = resolveAbsolutePath(cwd, expanded);
    const node = getNode(fs, abs);
    return node && node.type === 'file' ? abs : null;
  }

  if (fs[DEFAULT_ZSHRC_PATH]?.type === 'file') {
    return DEFAULT_ZSHRC_PATH;
  }
  if (fs[FALLBACK_ZSHRC_PATH]?.type === 'file') {
    return FALLBACK_ZSHRC_PATH;
  }
  return null;
}

/**
 * Parses and executes ~/.zshrc (or another sourced rc script) sequentially,
 * updating environment variables, zsh options, working directory, VFS state,
 * package state, and collecting any startup output lines.
 */
export function executeZshrcFile(params: {
  fs: VFileSystem;
  cwd: string;
  installedPackages: string[];
  runCommand: ZshrcCommandRunner;
  initialEnv?: Record<string, string>;
  initialOptions?: string[];
  targetPath?: string;
  visitedPaths?: Set<string>;
}): ZshrcExecutionResult {
  const {
    fs,
    cwd,
    installedPackages,
    runCommand,
    initialEnv = { ...DEFAULT_SHELL_ENV },
    initialOptions = ['autocd'],
    targetPath,
    visitedPaths = new Set<string>()
  } = params;

  const resolvedPath = resolveHomeZshrcPath(fs, targetPath, cwd);
  if (!resolvedPath) {
    return {
      found: false,
      path: targetPath || DEFAULT_ZSHRC_PATH,
      env: { ...initialEnv },
      shellOptions: [...initialOptions],
      fs,
      cwd,
      outputs: [],
      hasErrors: false,
      executedCount: 0,
      addedPackages: [],
      removedPackages: []
    };
  }

  if (visitedPaths.has(resolvedPath)) {
    return {
      found: true,
      path: resolvedPath,
      env: { ...initialEnv },
      shellOptions: [...initialOptions],
      fs,
      cwd,
      outputs: [`source: skipped recursive inclusion of ${resolvedPath}`],
      hasErrors: false,
      executedCount: 0,
      addedPackages: [],
      removedPackages: []
    };
  }

  const nextVisited = new Set(visitedPaths);
  nextVisited.add(resolvedPath);

  const fileNode = fs[resolvedPath];
  const content = fileNode?.content || '';
  const statements = parseZshrcStatements(content);

  let currentEnv: Record<string, string> = { ...initialEnv };
  let currentOptions = new Set<string>(initialOptions);
  let currentFs = fs;
  let currentCwd = cwd;
  let workingPkgs = [...installedPackages];
  const addedPackages: string[] = [];
  const removedPackages: string[] = [];
  const outputs: string[] = [];
  let hasErrors = false;
  let executedCount = 0;

  for (const stmt of statements) {
    // 1. Environment variable assignment: `export VAR=val` or `VAR=val`
    const assignMatch = stmt.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (assignMatch) {
      const varName = assignMatch[1];
      const rawVal = assignMatch[2];
      currentEnv[varName] = unquoteShellValue(rawVal, currentEnv);
      executedCount++;
      continue;
    }

    // 2. `unset VAR ...`
    if (/^unset\s+/.test(stmt)) {
      const vars = stmt.replace(/^unset\s+/, '').trim().split(/\s+/);
      vars.forEach(v => {
        if (v) delete currentEnv[v];
      });
      executedCount++;
      continue;
    }

    // 3. `setopt` / `unsetopt`
    if (/^setopt(?:\s+|$)/.test(stmt)) {
      const opts = stmt.replace(/^setopt\s*/, '').trim().split(/\s+/).filter(Boolean);
      opts.forEach(opt => currentOptions.add(opt.toLowerCase()));
      executedCount++;
      continue;
    }
    if (/^unsetopt(?:\s+|$)/.test(stmt)) {
      const opts = stmt.replace(/^unsetopt\s*/, '').trim().split(/\s+/).filter(Boolean);
      opts.forEach(opt => currentOptions.delete(opt.toLowerCase()));
      executedCount++;
      continue;
    }

    // 4. `autoload` / `bindkey` / `zstyle` / `compinit` (valid zsh setup lines)
    if (/^(?:autoload|bindkey|zstyle|compinit)\b/.test(stmt)) {
      executedCount++;
      continue;
    }

    // 5. `alias name="cmd"` already lives in the file and is automatically picked up
    // by collectUserSnippets(); skip re-writing to .ish_snippets on startup unless unalias
    if (/^alias\s+[A-Za-z_][A-Za-z0-9_-]*=/.test(stmt)) {
      executedCount++;
      continue;
    }

    // 6. Nested `source <file>` or `. <file>`
    const sourceMatch = stmt.match(/^(?:source|\.)\s+(.+)$/);
    if (sourceMatch) {
      const targetArg = unquoteShellValue(sourceMatch[1], currentEnv);
      const nested = executeZshrcFile({
        fs: currentFs,
        cwd: currentCwd,
        installedPackages: workingPkgs,
        runCommand,
        initialEnv: currentEnv,
        initialOptions: Array.from(currentOptions),
        targetPath: targetArg,
        visitedPaths: nextVisited
      });
      if (!nested.found) {
        outputs.push(`source: no such file or directory: ${targetArg}`);
        hasErrors = true;
      } else {
        currentEnv = nested.env;
        currentOptions = new Set(nested.shellOptions);
        currentFs = nested.fs;
        currentCwd = nested.cwd;
        outputs.push(...nested.outputs);
        if (nested.hasErrors) hasErrors = true;
        nested.addedPackages.forEach(p => {
          if (!workingPkgs.includes(p)) workingPkgs.push(p);
          if (!addedPackages.includes(p)) addedPackages.push(p);
        });
        nested.removedPackages.forEach(p => {
          workingPkgs = workingPkgs.filter(x => x !== p);
          if (!removedPackages.includes(p)) removedPackages.push(p);
        });
      }
      executedCount++;
      continue;
    }

    // 7. General shell commands (e.g. `echo`, `mkdir`, `cd`, `apk add`, `neofetch`, etc.)
    const res = runCommand(stmt, currentCwd, currentFs, workingPkgs, currentEnv);
    executedCount++;
    if (res.newEnv) {
      currentEnv = res.newEnv;
    }
    if (res.newFs) {
      currentFs = res.newFs;
    }
    if (res.newCwd) {
      currentCwd = res.newCwd;
    }
    if (res.isError) {
      hasErrors = true;
    }
    if (res.output) {
      outputs.push(res.output);
    }

    const effectiveCmd = res.expandedCommand || stmt;
    if (effectiveCmd.includes('apk add') && !res.isError) {
      const addMatches = effectiveCmd.match(/apk\s+add\s+([^&|;]+)/g);
      addMatches?.forEach(match => {
        const parts = match.trim().split(/\s+/).slice(2).filter(p => !p.startsWith('-'));
        parts.forEach(pkg => {
          const list = BUNDLE_ALIASES[pkg.toLowerCase()] || [pkg];
          list.forEach(item => {
            if (!workingPkgs.includes(item)) workingPkgs.push(item);
            if (!addedPackages.includes(item)) addedPackages.push(item);
          });
        });
      });
    } else if (effectiveCmd.includes('apk del') && !res.isError) {
      const delMatches = effectiveCmd.match(/apk\s+del\s+([^&|;]+)/g);
      delMatches?.forEach(match => {
        const parts = match.trim().split(/\s+/).slice(2).filter(p => !p.startsWith('-'));
        parts.forEach(pkg => {
          workingPkgs = workingPkgs.filter(x => x !== pkg);
          if (!removedPackages.includes(pkg)) removedPackages.push(pkg);
        });
      });
    }
  }

  return {
    found: true,
    path: resolvedPath,
    env: currentEnv,
    shellOptions: Array.from(currentOptions),
    fs: currentFs,
    cwd: currentCwd,
    outputs,
    hasErrors,
    executedCount,
    addedPackages,
    removedPackages
  };
}

export function formatZshPrompt(
  env: Record<string, string>,
  cwd: string
): {
  isDefaultLayout: boolean;
  userHostLabel: string;
  cwdLabel: string;
  symbol: string;
  renderedText: string;
} {
  const user = env.USER || 'root';
  const host = env.HOST || 'ish-alpine';
  const home = env.HOME || '/home/root';
  const cwdLabel =
    cwd === home
      ? '~'
      : cwd.startsWith(`${home}/`)
      ? `~${cwd.slice(home.length)}`
      : cwd === '/'
      ? '~'
      : cwd;

  const rawPrompt = env.PROMPT || env.PS1 || DEFAULT_SHELL_ENV.PROMPT;
  const isDefaultLayout =
    rawPrompt === '%n@%m:%~# ' ||
    rawPrompt === '%n@%m:%~#' ||
    rawPrompt === '%m:%~# ' ||
    rawPrompt === '\\h:\\w\\$ ';

  const renderedText = rawPrompt
    .replace(/%n|\\u/g, user)
    .replace(/%m|%M|\\h/g, host)
    .replace(/%~|\\w/g, cwdLabel)
    .replace(/%\/|%d/g, cwd)
    .replace(/%#|\\\$/g, '#')
    .trimEnd();

  return {
    isDefaultLayout,
    userHostLabel: rawPrompt.includes('%n') || rawPrompt.includes('\\u') ? `${user}@${host}` : host,
    cwdLabel,
    symbol: '#',
    renderedText: renderedText || `${user}@${host}:${cwdLabel}#`
  };
}
