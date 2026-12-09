import { VFileSystem } from '../types';
import {
  DEFAULT_SNIPPETS_CONTENT,
  ensureDirRecursive,
  savePersistedFS,
  writeNodeInMemory
} from './fs';

export { DEFAULT_SNIPPETS_CONTENT };
export const DEFAULT_SNIPPETS_PATH = '/home/root/.ish_snippets';
export const DEFAULT_ZSHRC_PATH = '/home/root/.zshrc';
export const LEGACY_BASHRC_PATH = '/root/.bashrc';
export const SNIPPET_FILES_STORAGE_KEY = 'ish_web_snippet_files';

export type SnippetKind = 'alias' | 'macro';

export interface UserSnippet {
  name: string;
  command: string;
  kind: SnippetKind;
  description?: string;
  sourcePath: string;
  lineNumber: number;
  hasPlaceholders: boolean;
  requiresArgs: boolean;
  argHints: string[];
  rawLine: string;
}

export interface SnippetParseIssue {
  lineNumber: number;
  line: string;
  reason: string;
  sourcePath: string;
}

export interface CollectedSnippets {
  snippets: UserSnippet[];
  byName: Map<string, UserSnippet>;
  issues: SnippetParseIssue[];
  activeFiles: string[];
}

export function getConfiguredSnippetFiles(): string[] {
  try {
    const raw = localStorage.getItem(SNIPPET_FILES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const clean = parsed
          .filter((p): p is string => typeof p === 'string' && p.startsWith('/'))
          .filter((p, i, arr) => arr.indexOf(p) === i);
        if (clean.length > 0) {
          return clean;
        }
      }
    }
  } catch {}
  return [DEFAULT_SNIPPETS_PATH, DEFAULT_ZSHRC_PATH, LEGACY_BASHRC_PATH];
}

export function saveConfiguredSnippetFiles(paths: string[]): string[] {
  const unique = Array.from(
    new Set(paths.filter(p => typeof p === 'string' && p.startsWith('/')))
  );
  const next = unique.length > 0 ? unique : [DEFAULT_SNIPPETS_PATH, LEGACY_BASHRC_PATH];
  try {
    localStorage.setItem(SNIPPET_FILES_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('ish:snippets-config-updated', { detail: next }));
  } catch {}
  return next;
}

export function toggleCustomSnippetFile(path: string): string[] {
  const current = getConfiguredSnippetFiles();
  if (current.includes(path)) {
    // Keep at least DEFAULT_SNIPPETS_PATH if toggling off everything else
    const filtered = current.filter(p => p !== path);
    return saveConfiguredSnippetFiles(
      filtered.length > 0 ? filtered : [DEFAULT_SNIPPETS_PATH]
    );
  }
  return saveConfiguredSnippetFiles([path, ...current]);
}

export function ensureUserSnippetsFile(
  fs: VFileSystem,
  forceReset = false
): { fs: VFileSystem; changed: boolean } {
  if (!fs['/']) {
    return { fs, changed: false };
  }

  const existing = fs[DEFAULT_SNIPPETS_PATH];
  if (existing && !forceReset) {
    return { fs, changed: false };
  }

  const dirRes = ensureDirRecursive(fs, '/home/root', false);
  if (dirRes.error) {
    return { fs, changed: false };
  }

  const now = new Date().toISOString();
  const nextFs = writeNodeInMemory(dirRes.fs, DEFAULT_SNIPPETS_PATH, {
    name: '.ish_snippets',
    type: 'file',
    content: DEFAULT_SNIPPETS_CONTENT,
    parentPath: '/home/root',
    path: DEFAULT_SNIPPETS_PATH,
    size: DEFAULT_SNIPPETS_CONTENT.length,
    createdAt: existing?.createdAt || now,
    modifiedAt: now
  });

  savePersistedFS(nextFs);
  return { fs: nextFs, changed: true };
}

function stripInlineCommentOutsideQuotes(line: string): string {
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

function unquoteValue(raw: string): { value: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: '', error: 'Empty command expansion' };

  const first = trimmed[0];
  if (first === '"' || first === "'") {
    let closedIdx = -1;
    for (let i = 1; i < trimmed.length; i++) {
      if (trimmed[i] === first && (first === "'" || trimmed[i - 1] !== '\\')) {
        closedIdx = i;
        break;
      }
    }
    if (closedIdx === -1) {
      return { value: '', error: `Unclosed ${first} quote` };
    }
    const inner = trimmed.slice(1, closedIdx);
    const trailing = stripInlineCommentOutsideQuotes(trimmed.slice(closedIdx + 1));
    if (trailing) {
      return {
        value: first === '"' ? inner.replace(/\\"/g, '"') : inner
      };
    }
    return {
      value: first === '"' ? inner.replace(/\\"/g, '"') : inner
    };
  }

  return { value: stripInlineCommentOutsideQuotes(trimmed) };
}

function extractPlaceholderMeta(command: string): {
  hasPlaceholders: boolean;
  requiresArgs: boolean;
  argHints: string[];
} {
  const tokens: string[] = [];
  let requiresArgs = false;
  let hasPlaceholders = false;

  const defaultRegex = /\$\{(\d+):-[^}]*\}/g;
  let m: RegExpExecArray | null;
  while ((m = defaultRegex.exec(command)) !== null) {
    hasPlaceholders = true;
    if (!tokens.includes(m[0])) tokens.push(m[0]);
  }

  const cleanWithoutDefaults = command.replace(/\$\{\d+:-[^}]*\}/g, '');
  const numberedRegex = /\$(\d+)/g;
  while ((m = numberedRegex.exec(cleanWithoutDefaults)) !== null) {
    hasPlaceholders = true;
    requiresArgs = true;
    const hint = `$${m[1]}`;
    if (!tokens.includes(hint)) tokens.push(hint);
  }

  if (/\$(?:@|\*)/.test(command)) {
    hasPlaceholders = true;
    if (!tokens.includes('$@')) tokens.push('$@');
  }

  return { hasPlaceholders, requiresArgs, argHints: tokens };
}

export function parseSnippetFileContent(
  content: string,
  sourcePath = DEFAULT_SNIPPETS_PATH
): { snippets: UserSnippet[]; issues: SnippetParseIssue[] } {
  const lines = content.split(/\r?\n/);
  const snippets: UserSnippet[] = [];
  const issues: SnippetParseIssue[] = [];

  let pendingComment: string | undefined;
  let blockFn: {
    name: string;
    startLine: number;
    bodyLines: string[];
    description?: string;
    rawLines: string[];
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (blockFn) {
      blockFn.rawLines.push(rawLine);
      if (trimmed === '}' || trimmed === '};') {
        const cleanedBody = blockFn.bodyLines
          .map(l => stripInlineCommentOutsideQuotes(l).replace(/;\s*$/, '').trim())
          .filter(Boolean)
          .join(' && ');
        if (!cleanedBody) {
          issues.push({
            lineNumber: blockFn.startLine,
            line: `${blockFn.name}() { ... }`,
            reason: 'Function macro has an empty body',
            sourcePath
          });
        } else {
          const meta = extractPlaceholderMeta(cleanedBody);
          snippets.push({
            name: blockFn.name,
            command: cleanedBody,
            kind: 'macro',
            description: blockFn.description,
            sourcePath,
            lineNumber: blockFn.startLine,
            ...meta,
            rawLine: blockFn.rawLines.join('\n')
          });
        }
        blockFn = null;
        pendingComment = undefined;
      } else if (trimmed && !trimmed.startsWith('#')) {
        blockFn.bodyLines.push(trimmed);
      }
      continue;
    }

    if (!trimmed) {
      pendingComment = undefined;
      continue;
    }

    if (trimmed.startsWith('#')) {
      const commentText = trimmed.replace(/^#+\s*/, '').trim();
      if (
        commentText &&
        !commentText.startsWith('Supported') &&
        !commentText.startsWith('iSH User') &&
        !commentText.startsWith('Edit ') &&
        !commentText.startsWith('Changes ') &&
        !commentText.startsWith('alias <') &&
        !commentText.startsWith('<name>') &&
        !commentText.startsWith('@macro')
      ) {
        pendingComment = commentText;
      }
      continue;
    }

    // 1. alias name="command" | alias name='command'
    if (trimmed === 'alias' || /^alias\s+/.test(trimmed)) {
      const rest = trimmed.replace(/^alias\s*/, '');
      const eqIdx = rest.indexOf('=');
      if (eqIdx <= 0) {
        issues.push({
          lineNumber: lineNum,
          line: trimmed,
          reason: "Expected format: alias name='command'",
          sourcePath
        });
        pendingComment = undefined;
        continue;
      }

      const name = rest.slice(0, eqIdx).trim();
      if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(name)) {
        issues.push({
          lineNumber: lineNum,
          line: trimmed,
          reason: `Invalid alias name '${name}'`,
          sourcePath
        });
        pendingComment = undefined;
        continue;
      }

      const rawVal = rest.slice(eqIdx + 1);
      const parsedVal = unquoteValue(rawVal);
      if (parsedVal.error || !parsedVal.value) {
        issues.push({
          lineNumber: lineNum,
          line: trimmed,
          reason: parsedVal.error || 'Missing command after =',
          sourcePath
        });
        pendingComment = undefined;
        continue;
      }

      const cleanCmd = parsedVal.value.trim();
      const meta = extractPlaceholderMeta(cleanCmd);
      snippets.push({
        name,
        command: cleanCmd,
        kind: meta.hasPlaceholders ? 'macro' : 'alias',
        description: pendingComment,
        sourcePath,
        lineNumber: lineNum,
        ...meta,
        rawLine: trimmed
      });
      pendingComment = undefined;
      continue;
    }

    // 2. Explicit macro syntax: `@macro name = command` or `macro name = command`
    const macroMatch = trimmed.match(/^@?macro\s+([a-zA-Z_][a-zA-Z0-9_-]*)\s*(?:=|:)\s*(.+)$/);
    if (macroMatch) {
      const name = macroMatch[1];
      const cmdRaw = stripInlineCommentOutsideQuotes(macroMatch[2]).trim();
      if (!cmdRaw) {
        issues.push({
          lineNumber: lineNum,
          line: trimmed,
          reason: 'Empty macro command body',
          sourcePath
        });
      } else {
        const meta = extractPlaceholderMeta(cmdRaw);
        snippets.push({
          name,
          command: cmdRaw,
          kind: 'macro',
          description: pendingComment,
          sourcePath,
          lineNumber: lineNum,
          ...meta,
          rawLine: trimmed
        });
      }
      pendingComment = undefined;
      continue;
    }

    // 3. Single-line bash function macro: `name() { command; }` or `function name { command; }`
    const singleFnMatch = trimmed.match(
      /^(?:function\s+)?([a-zA-Z_][a-zA-Z0-9_-]*)\s*(?:\(\s*\))?\s*\{\s*(.+?)\s*;?\s*\}$/
    );
    if (singleFnMatch) {
      const name = singleFnMatch[1];
      const body = stripInlineCommentOutsideQuotes(singleFnMatch[2]).replace(/;\s*$/, '').trim();
      if (!body) {
        issues.push({
          lineNumber: lineNum,
          line: trimmed,
          reason: 'Empty function macro body',
          sourcePath
        });
      } else {
        const meta = extractPlaceholderMeta(body);
        snippets.push({
          name,
          command: body,
          kind: 'macro',
          description: pendingComment,
          sourcePath,
          lineNumber: lineNum,
          ...meta,
          rawLine: trimmed
        });
      }
      pendingComment = undefined;
      continue;
    }

    // 4. Multi-line bash function macro opener: `name() {`
    const multiFnMatch = trimmed.match(
      /^(?:function\s+)?([a-zA-Z_][a-zA-Z0-9_-]*)\s*(?:\(\s*\))?\s*\{\s*(.*)$/
    );
    if (multiFnMatch) {
      const name = multiFnMatch[1];
      const firstBody = multiFnMatch[2].trim();
      blockFn = {
        name,
        startLine: lineNum,
        bodyLines: firstBody ? [firstBody] : [],
        description: pendingComment,
        rawLines: [rawLine]
      };
      pendingComment = undefined;
      continue;
    }

    // Ignore harmless shell environment assignments like `PS1=...`, `PROMPT=...`, or `export FOO=bar`
    if (/^(?:export\s+)?[A-Za-z_][A-Za-z0-9_]*=/.test(trimmed)) {
      pendingComment = undefined;
      continue;
    }

    // Ignore valid zshrc shell initialization commands when parsing aliases/macros from ~/.zshrc
    if (
      /^(?:setopt|unsetopt|autoload|bindkey|compinit|zstyle|unset|source|\.)\b/.test(trimmed) ||
      sourcePath.endsWith('.zshrc')
    ) {
      pendingComment = undefined;
      continue;
    }

    issues.push({
      lineNumber: lineNum,
      line: trimmed,
      reason: 'Unrecognized syntax (use alias name="cmd" or name() { cmd; })',
      sourcePath
    });
    pendingComment = undefined;
  }

  if (blockFn) {
    issues.push({
      lineNumber: blockFn.startLine,
      line: `${blockFn.name}() {`,
      reason: "Unclosed macro block (missing closing '}')",
      sourcePath
    });
  }

  return { snippets, issues };
}

export function collectUserSnippets(
  fs: VFileSystem,
  extraPaths?: string[]
): CollectedSnippets {
  const configured = extraPaths ?? getConfiguredSnippetFiles();
  const candidateFiles = Array.from(
    new Set([...configured, DEFAULT_SNIPPETS_PATH, DEFAULT_ZSHRC_PATH, LEGACY_BASHRC_PATH])
  );

  const byName = new Map<string, UserSnippet>();
  const allSnippets: UserSnippet[] = [];
  const allIssues: SnippetParseIssue[] = [];
  const activeFiles: string[] = [];

  for (const path of candidateFiles) {
    const node = fs[path];
    if (!node || node.type !== 'file') continue;
    activeFiles.push(path);
    const { snippets, issues } = parseSnippetFileContent(node.content || '', path);
    allIssues.push(...issues);
    for (const snip of snippets) {
      // Earlier candidate paths take priority (user's .ish_snippets overrides default .bashrc aliases)
      if (!byName.has(snip.name)) {
        byName.set(snip.name, snip);
        allSnippets.push(snip);
      }
    }
  }

  return {
    snippets: allSnippets,
    byName,
    issues: allIssues,
    activeFiles
  };
}

function tokenizeArgsPreservingQuotes(segment: string): {
  tokens: string[];
  rawTokens: string[];
} {
  const tokens: string[] = [];
  const rawTokens: string[] = [];
  let cur = '';
  let curRaw = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      curRaw += ch;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      curRaw += ch;
    } else if (/\s/.test(ch) && !inSingle && !inDouble) {
      if (curRaw.length > 0) {
        tokens.push(cur);
        rawTokens.push(curRaw);
        cur = '';
        curRaw = '';
      }
    } else {
      cur += ch;
      curRaw += ch;
    }
  }
  if (curRaw.length > 0) {
    tokens.push(cur);
    rawTokens.push(curRaw);
  }

  return { tokens, rawTokens };
}

function splitTopLevelChain(
  cmd: string
): Array<{ segment: string; operatorAfter: string }> {
  const parts: Array<{ segment: string; operatorAfter: string }> = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (!inSingle && !inDouble) {
      if (cmd.slice(i, i + 2) === '&&') {
        parts.push({ segment: current.trim(), operatorAfter: ' && ' });
        current = '';
        i++;
      } else if (ch === '|' && cmd[i + 1] !== '|') {
        parts.push({ segment: current.trim(), operatorAfter: ' | ' });
        current = '';
      } else if (ch === ';') {
        parts.push({ segment: current.trim(), operatorAfter: '; ' });
        current = '';
      } else {
        current += ch;
      }
    } else {
      current += ch;
    }
  }

  if (current.trim().length > 0 || parts.length === 0) {
    parts.push({ segment: current.trim(), operatorAfter: '' });
  }
  return parts;
}

function substituteMacroArgs(template: string, rawArgs: string[], unquotedArgs: string[]): string {
  let out = template;
  let usedPlaceholder = false;

  // Replace ${1:-fallback} style parameters first
  out = out.replace(/\$\{(\d+):-([^}]*)\}/g, (_match, idxStr, fallback) => {
    usedPlaceholder = true;
    const idx = parseInt(idxStr, 10) - 1;
    const supplied = rawArgs[idx];
    return supplied !== undefined && supplied !== '' ? supplied : fallback;
  });

  // Replace $1..$9 positional placeholders
  out = out.replace(/\$(\d+)/g, (_match, idxStr) => {
    usedPlaceholder = true;
    const idx = parseInt(idxStr, 10) - 1;
    return rawArgs[idx] ?? '';
  });

  // Replace $@ and $* with full trailing arg list
  if (/\$(?:@|\*)/.test(out)) {
    usedPlaceholder = true;
    const joined = rawArgs.join(' ');
    out = out.replace(/\$(?:@|\*)/g, joined);
  }

  // Collapse double spaces introduced by omitted optional positional params
  out = out.replace(/\s{2,}/g, ' ').trim();

  // For parameterless bash aliases (e.g. `ll /etc` -> `ls -la /etc`), append extra args
  if (!usedPlaceholder && unquotedArgs.length > 0) {
    out = `${out} ${rawArgs.join(' ')}`.trim();
  }

  return out;
}

export function expandUserSnippetCommand(
  rawCmd: string,
  fs: VFileSystem,
  extraPaths?: string[],
  maxDepth = 5
): { expanded: string; matchedNames: string[] } {
  const { byName } = collectUserSnippets(fs, extraPaths);
  if (byName.size === 0 || !rawCmd.trim()) {
    return { expanded: rawCmd, matchedNames: [] };
  }

  const matchedNames: string[] = [];

  const expandRecursive = (
    inputCmd: string,
    depth: number,
    visited: Set<string>
  ): string => {
    if (depth >= maxDepth) return inputCmd;

    const pieces = splitTopLevelChain(inputCmd);
    const expandedPieces = pieces.map(({ segment, operatorAfter }) => {
      if (!segment) return '';

      const { tokens, rawTokens } = tokenizeArgsPreservingQuotes(segment);
      if (tokens.length === 0) return segment + operatorAfter;

      const head = tokens[0];
      // Do not macro-expand when user explicitly defines or inspects aliases (`alias ...`, `unalias ...`)
      if (head === 'alias' || head === 'unalias' || head === 'snippets') {
        return segment + operatorAfter;
      }

      const snippet = byName.get(head);
      if (!snippet || visited.has(head)) {
        return segment + operatorAfter;
      }

      if (!matchedNames.includes(head)) {
        matchedNames.push(head);
      }

      const nextVisited = new Set(visited);
      nextVisited.add(head);

      const substituted = substituteMacroArgs(
        snippet.command,
        rawTokens.slice(1),
        tokens.slice(1)
      );

      const deeper = expandRecursive(substituted, depth + 1, nextVisited);
      return deeper + operatorAfter;
    });

    return expandedPieces.join('').trim();
  };

  const expanded = expandRecursive(rawCmd.trim(), 0, new Set());
  return { expanded, matchedNames };
}

export function upsertSnippetInFile(
  fs: VFileSystem,
  targetPath: string,
  name: string,
  command: string,
  kind: SnippetKind = 'alias'
): { fs: VFileSystem; error?: string } {
  const cleanName = name.trim();
  const cleanCommand = command.trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(cleanName)) {
    return {
      fs,
      error: `Invalid shortcut name '${cleanName}'. Use letters, numbers, hyphens, or underscores.`
    };
  }
  if (!cleanCommand) {
    return { fs, error: 'Command body cannot be empty.' };
  }

  const parentPath = targetPath.split('/').slice(0, -1).join('/') || '/';
  const dirRes = ensureDirRecursive(fs, parentPath, false);
  if (dirRes.error) {
    return { fs, error: dirRes.error };
  }

  const existingNode = dirRes.fs[targetPath];
  const prevContent =
    existingNode && existingNode.type === 'file' ? existingNode.content || '' : '';

  const formattedLine =
    kind === 'macro'
      ? `${cleanName}() { ${cleanCommand.replace(/;\s*$/, '')}; }`
      : `alias ${cleanName}=${JSON.stringify(cleanCommand)}`;

  const lines = prevContent ? prevContent.split(/\r?\n/) : [];
  let replaced = false;

  const updatedLines = lines.map(line => {
    const trimmed = line.trim();
    const isSameAlias = new RegExp(`^alias\\s+${cleanName}=`).test(trimmed);
    const isSameFn = new RegExp(`^(?:function\\s+)?${cleanName}\\s*(?:\\(\\s*\\))?\\s*\\{`).test(
      trimmed
    );
    const isSameMacro = new RegExp(`^@?macro\\s+${cleanName}\\s*(?:=|:)`).test(trimmed);
    if (!replaced && (isSameAlias || isSameFn || isSameMacro)) {
      replaced = true;
      return formattedLine;
    }
    return line;
  });

  if (!replaced) {
    if (updatedLines.length > 0 && updatedLines[updatedLines.length - 1] !== '') {
      updatedLines.push('');
    }
    updatedLines.push(formattedLine);
  }

  const nextContent = updatedLines.join('\n').replace(/\n*$/, '\n');
  const now = new Date().toISOString();
  const fileName = targetPath.split('/').pop() || '.ish_snippets';

  const nextFs = writeNodeInMemory(dirRes.fs, targetPath, {
    name: fileName,
    type: 'file',
    content: nextContent,
    parentPath,
    path: targetPath,
    size: nextContent.length,
    createdAt: existingNode?.createdAt || now,
    modifiedAt: now
  });

  const saved = savePersistedFS(nextFs);
  if (!saved.ok) {
    return { fs, error: saved.error };
  }
  return { fs: nextFs };
}

export function removeSnippetFromFile(
  fs: VFileSystem,
  targetPath: string,
  name: string
): { fs: VFileSystem; removed: boolean } {
  const node = fs[targetPath];
  if (!node || node.type !== 'file') {
    return { fs, removed: false };
  }

  const lines = (node.content || '').split(/\r?\n/);
  const filtered: string[] = [];
  let removed = false;
  let skippingBlock = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (skippingBlock) {
      if (trimmed === '}' || trimmed === '};') {
        skippingBlock = false;
      }
      continue;
    }

    const isAlias = new RegExp(`^alias\\s+${name}=`).test(trimmed);
    const isMacro = new RegExp(`^@?macro\\s+${name}\\s*(?:=|:)`).test(trimmed);
    const isSingleFn = new RegExp(
      `^(?:function\\s+)?${name}\\s*(?:\\(\\s*\\))?\\s*\\{.*\\};?$`
    ).test(trimmed);
    const isMultiFn = new RegExp(
      `^(?:function\\s+)?${name}\\s*(?:\\(\\s*\\))?\\s*\\{`
    ).test(trimmed);

    if (isAlias || isMacro || isSingleFn) {
      removed = true;
      continue;
    }
    if (isMultiFn) {
      removed = true;
      skippingBlock = true;
      continue;
    }

    filtered.push(line);
  }

  if (!removed) {
    return { fs, removed: false };
  }

  const nextContent = filtered.join('\n').replace(/\n*$/, '\n');
  const nextFs = writeNodeInMemory(fs, targetPath, {
    ...node,
    content: nextContent,
    size: nextContent.length,
    modifiedAt: new Date().toISOString()
  });

  savePersistedFS(nextFs);
  return { fs: nextFs, removed: true };
}
