import { Package, VFileSystem, Process } from '../types';
import { resolveAbsolutePath, getNode, createFileNode, createDirNode, deleteNode, ensureDirRecursive } from './fs';
import { BUNDLE_ALIASES } from './bundles';
import {
  collectUserSnippets,
  expandUserSnippetCommand,
  upsertSnippetInFile,
  removeSnippetFromFile,
  getConfiguredSnippetFiles,
  DEFAULT_SNIPPETS_PATH
} from './snippets';
import {
  formatPsOutput,
  killProcessByPid,
  killProcessesByPattern,
  spawnBackgroundProcess
} from './processes';
import { validateWalletAddress } from './walletValidator';
import { DEFAULT_SHELL_ENV, expandShellVariables } from './zshrc';
import {
  KNOWN_4BYTE_SELECTORS,
  computeSoliditySelector,
  convertCryptoUnits,
  decodeEvmCalldata,
  keccak256Hex,
  toEip55ChecksumAddress
} from './cryptoResearch';
import { formatBigIntUnits, parseDecimalUnitsToBigInt } from './walletConnector';

export const INITIAL_PACKAGES: Package[] = [
  // Core & Base Utilities
  {
    name: 'curl',
    version: '8.5.0-r0',
    description: 'Command line tool for transferring data with URLs',
    installed: true,
    category: 'net-utils',
    commands: ['curl'],
    size: '2.4 MB'
  },
  {
    name: 'neofetch',
    version: '7.1.0-r1',
    description: 'A fast, highly customizable system info script',
    installed: false,
    category: 'utils',
    commands: ['neofetch'],
    size: '1.2 MB'
  },
  {
    name: 'htop',
    version: '3.2.2-r1',
    description: 'Interactive process viewer',
    installed: false,
    category: 'sys-utils',
    commands: ['htop'],
    size: '1.8 MB'
  },
  {
    name: 'python3',
    version: '3.11.5-r0',
    description: 'The Python programming language v3',
    installed: false,
    category: 'languages',
    commands: ['python3', 'python'],
    size: '42.5 MB'
  },
  {
    name: 'fortune',
    version: '1.99.1-r3',
    description: 'Prints a random, hopefully interesting, adage',
    installed: false,
    category: 'games',
    commands: ['fortune'],
    size: '450 KB'
  },
  {
    name: 'figlet',
    version: '2.2.5-r2',
    description: 'Program for making large letters out of ordinary text',
    installed: false,
    category: 'utils',
    commands: ['figlet'],
    size: '800 KB'
  },

  // Cybersecurity & Reconnaissance
  {
    name: 'nmap',
    version: '7.94-r0',
    description: 'Network exploration tool and security / port scanner',
    installed: false,
    category: 'cybersecurity',
    commands: ['nmap'],
    size: '16.4 MB'
  },
  {
    name: 'tcpdump',
    version: '4.99.4-r1',
    description: 'Powerful command-line packet analyzer & traffic sniffer',
    installed: false,
    category: 'cybersecurity',
    commands: ['tcpdump'],
    size: '3.1 MB'
  },
  {
    name: 'netcat',
    version: '1.10-r11',
    description: 'The TCP/IP Swiss army knife for reading and writing sockets',
    installed: false,
    category: 'cybersecurity',
    commands: ['nc', 'netcat'],
    size: '420 KB'
  },
  {
    name: 'netcat-openbsd',
    version: '1.10-r11',
    description: 'OpenBSD netcat TCP/IP stream utility with IPv6, zero-I/O probing & proxy relay',
    installed: false,
    category: 'cybersecurity',
    commands: ['nc', 'netcat'],
    size: '420 KB'
  },
  {
    name: 'wireshark-cli',
    version: '4.2.4-r0',
    description: 'Wireshark CLI network protocol analyzer (tshark, capinfos, dumpcap)',
    installed: false,
    category: 'cybersecurity',
    commands: ['tshark', 'wireshark-cli', 'capinfos'],
    size: '28.5 MB'
  },
  {
    name: 'whois',
    version: '5.5.20-r0',
    description: 'Intelligent RFC 3912 client for domain & IP WHOIS lookup',
    installed: false,
    category: 'cybersecurity',
    commands: ['whois'],
    size: '640 KB'
  },
  {
    name: 'nikto',
    version: '2.5.0-r1',
    description: 'Web server security assessment & CGI vulnerability scanner',
    installed: false,
    category: 'cybersecurity',
    commands: ['nikto'],
    size: '4.8 MB'
  },
  {
    name: 'sqlmap',
    version: '1.8.2-r0',
    description: 'Automatic SQL injection and database takeover tool',
    installed: false,
    category: 'cybersecurity',
    commands: ['sqlmap'],
    size: '18.2 MB'
  },
  {
    name: 'hydra',
    version: '9.5-r2',
    description: 'Fast and flexible network login brute-force password cracker',
    installed: false,
    category: 'cybersecurity',
    commands: ['hydra'],
    size: '5.6 MB'
  },
  {
    name: 'john',
    version: '1.9.0-r3',
    description: 'John the Ripper password security auditing and hash cracker',
    installed: false,
    category: 'cybersecurity',
    commands: ['john'],
    size: '12.4 MB'
  },
  {
    name: 'aircrack-ng',
    version: '1.7-r1',
    description: '802.11 WEP and WPA/WPA2-PSK key cracking & packet suite',
    installed: false,
    category: 'cybersecurity',
    commands: ['aircrack-ng'],
    size: '8.9 MB'
  },
  {
    name: 'openssl',
    version: '3.1.4-r2',
    description: 'Cryptography and SSL/TLS diagnostic and certificate toolkit',
    installed: false,
    category: 'cybersecurity',
    commands: ['openssl'],
    size: '7.8 MB'
  },
  {
    name: 'gnupg',
    version: '2.4.4-r0',
    description: 'GNU Privacy Guard (OpenPGP) encryption, decryption, and signing suite',
    installed: false,
    category: 'cybersecurity',
    commands: ['gpg', 'gnupg'],
    size: '6.2 MB'
  },
  {
    name: 'hashcat',
    version: '6.2.6-r1',
    description: 'Advanced password recovery and cryptographic hash auditing utility',
    installed: false,
    category: 'cybersecurity',
    commands: ['hashcat'],
    size: '19.6 MB'
  },
  {
    name: 'bitcoin-cli',
    version: '26.0-r0',
    description: 'Bitcoin Core JSON-RPC command-line client for node & mempool control',
    installed: false,
    category: 'cybersecurity',
    commands: ['bitcoin-cli'],
    size: '9.4 MB'
  },
  {
    name: 'electrum',
    version: '4.5.4-r0',
    description: 'Lightweight Bitcoin SPV wallet CLI with BIP-39 & hardware support',
    installed: false,
    category: 'cybersecurity',
    commands: ['electrum'],
    size: '11.2 MB'
  },
  {
    name: 'monero-wallet-cli',
    version: '0.18.3.1-r0',
    description: 'Monero (XMR) RingCT & stealth-address privacy wallet command-line interface',
    installed: false,
    category: 'cybersecurity',
    commands: ['monero-wallet-cli'],
    size: '18.1 MB'
  },
  {
    name: 'foundry-cast',
    version: '0.2.0-r0',
    description: 'Foundry EVM Web3 Swiss-army knife (cast) for RPC calls, Keccak-256, ABI & Wei units',
    installed: false,
    category: 'cybersecurity',
    commands: ['cast'],
    size: '8.9 MB'
  },
  {
    name: 'strace',
    version: '6.6-r0',
    description: 'Diagnostic, debugging and system call execution tracer',
    installed: false,
    category: 'cybersecurity',
    commands: ['strace'],
    size: '2.3 MB'
  },
  {
    name: 'lsof',
    version: '4.99.0-r0',
    description: 'List open files, process handles, and network connections',
    installed: false,
    category: 'cybersecurity',
    commands: ['lsof'],
    size: '1.1 MB'
  },
  {
    name: 'binutils',
    version: '2.41-r0',
    description: 'Binary utilities: strings, objdump, and readelf',
    installed: false,
    category: 'cybersecurity',
    commands: ['strings', 'objdump', 'readelf'],
    size: '14.5 MB'
  },
  {
    name: 'socat',
    version: '1.8.0.0-r0',
    description: 'Multipurpose bidirectional relay for data streams',
    installed: false,
    category: 'cybersecurity',
    commands: ['socat'],
    size: '1.4 MB'
  },

  // DevOps & Sysadmin
  {
    name: 'git',
    version: '2.43.0-r0',
    description: 'Fast, scalable, distributed revision control system',
    installed: false,
    category: 'sysadmin',
    commands: ['git'],
    size: '32.1 MB'
  },
  {
    name: 'tmux',
    version: '3.3a-r2',
    description: 'Terminal multiplexer with multiple virtual pseudo-terminals',
    installed: false,
    category: 'sysadmin',
    commands: ['tmux'],
    size: '2.8 MB'
  },
  {
    name: 'jq',
    version: '1.7.1-r0',
    description: 'Lightweight and flexible command-line JSON processor',
    installed: false,
    category: 'sysadmin',
    commands: ['jq'],
    size: '950 KB'
  },
  {
    name: 'tree',
    version: '2.1.1-r0',
    description: 'Recursive directory listing program generating indented tree',
    installed: false,
    category: 'sysadmin',
    commands: ['tree'],
    size: '320 KB'
  },
  {
    name: 'openssh',
    version: '9.6_p1-r0',
    description: 'OpenSSH remote terminal login client and server suite',
    installed: false,
    category: 'sysadmin',
    commands: ['ssh'],
    size: '4.6 MB'
  },
  {
    name: 'openssh-client',
    version: '9.6_p1-r0',
    description: 'OpenSSH remote login client, scp secure copy, and sftp transfer',
    installed: false,
    category: 'sysadmin',
    commands: ['ssh', 'scp', 'sftp'],
    size: '4.6 MB'
  },

  // Languages & Data
  {
    name: 'py3-pip',
    version: '23.3.1-r0',
    description: 'The PyPA recommended tool for installing Python packages',
    installed: false,
    category: 'languages',
    commands: ['pip', 'pip3'],
    size: '8.4 MB'
  },
  {
    name: 'sqlite',
    version: '3.44.2-r0',
    description: 'Command-line interface for SQLite relational database',
    installed: false,
    category: 'languages',
    commands: ['sqlite3'],
    size: '3.9 MB'
  },

  // Fun & Aesthetics
  {
    name: 'cmatrix',
    version: '2.0-r2',
    description: 'Simulates the display from The Matrix in console',
    installed: false,
    category: 'games',
    commands: ['cmatrix'],
    size: '180 KB'
  },
  {
    name: 'cowsay',
    version: '3.7.0-r0',
    description: 'Configurable talking character ASCII generator',
    installed: false,
    category: 'games',
    commands: ['cowsay'],
    size: '120 KB'
  }
];

export const FORTUNES = [
  "You will have a nice day.",
  "Computers are like air conditioning: they block working when you open Windows.",
  "An ounce of practice is worth more than tons of preaching.",
  "There are 10 types of people in the world: those who understand binary, and those who don't.",
  "To err is human, but to really foul things up you need a computer.",
  "A shell in hand is worth two in the active processes.",
  "A bug in code is worth three hours of debugging.",
  "The best error message is the one that never happens.",
  "iSH brings Alpine Linux to your iOS device... and now your browser!",
  "Great things take time. Unless you are running on an x86 JIT compiler, then they take microseconds."
];

// ASCII art helper for figlet-like simulation
export function getFigletArt(text: string): string {
  const letters: { [key: string]: string[] } = {
    'A': ['  ▲  ', ' ▲ ▲ ', '▲   ▲', '▲▲▲▲▲', '▲   ▲'],
    'B': ['■■■  ', '■  ■ ', '■■■  ', '■  ■ ', '■■■  '],
    'C': [' ■■■ ', '■    ', '■    ', '■    ', ' ■■■ '],
    'D': ['■■■  ', '■  ■ ', '■  ■ ', '■  ■ ', '■■■  '],
    'E': ['■■■■■', '■    ', '■■■  ', '■    ', '■■■■■'],
    'F': ['■■■■■', '■    ', '■■■  ', '■    ', '■    '],
    'G': [' ■■■ ', '■    ', '■  ■■', '■   ■', ' ■■■ '],
    'H': ['■   ■', '■   ■', '■■■■■', '■   ■', '■   ■'],
    'I': ['■■■■■', '  ■  ', '  ■  ', '  ■  ', '■■■■■'],
    'J': ['  ■■■', '    ■', '    ■', '■   ■', ' ■■■ '],
    'K': ['■   ■', '■  ■ ', '■■   ', '■  ■ ', '■   ■'],
    'L': ['■    ', '■    ', '■    ', '■    ', '■■■■■'],
    'M': ['▲   ▲', '▲▲ ▲▲', '▲ ▲ ▲', '▲   ▲', '▲   ▲'],
    'N': ['■   ■', '■■  ■', '■ ■ ■', '■  ■■', '■   ■'],
    'O': [' ■■■ ', '■   ■', '■   ■', '■   ■', ' ■■■ '],
    'P': ['■■■  ', '■  ■ ', '■■■  ', '■    ', '■    '],
    'Q': [' ■■■ ', '■   ■', '■   ■', '■  ■ ', ' ■■ ■'],
    'R': ['■■■  ', '■  ■ ', '■■■  ', '■  ■ ', '■   ■'],
    'S': [' ■■■ ', '■    ', ' ■■■ ', '    ■', '■■■  '],
    'T': ['■■■■■', '  ■  ', '  ■  ', '  ■  ', '  ■  '],
    'U': ['■   ■', '■   ■', '■   ■', '■   ■', ' ■■■ '],
    'V': ['▼   ▼', '▼   ▼', '▼   ▼', ' ▼ ▼ ', '  ▼  '],
    'W': ['▼   ▼', '▼   ▼', '▼ ▽ ▼', '▼ ▽ ▼', ' ▼ ▼ '],
    'X': ['■   ■', ' ■ ■ ', '  ■  ', ' ■ ■ ', '■   ■'],
    'Y': ['■   ■', ' ■ ■ ', '  ■  ', '  ■  ', '  ■  '],
    'Z': ['■■■■■', '   ■ ', '  ■  ', ' ■   ', '■■■■■'],
    ' ': ['     ', '     ', '     ', '     ', '     ']
  };

  const rows = ['', '', '', '', ''];
  const upperText = text.toUpperCase();

  for (let i = 0; i < upperText.length; i++) {
    const char = upperText[i];
    const art = letters[char] || letters[' '];
    for (let r = 0; r < 5; r++) {
      rows[r] += art[r] + '  ';
    }
  }

  return rows.join('\n');
}

export const ALPINE_LOGO_ASCII = `
   /\\  /\\
  /  \\/  \\      ▲ Alpine Linux
 /        \\     
/__________\\    
`;

export interface LiveMetricsSnapshot {
  cpu: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  swapUsedMb: number;
  swapTotalMb: number;
  loadAvg: [number, number, number];
  uptimeSeconds: number;
  activeTask?: string;
}

export interface CommandResult {
  output: string;
  isError?: boolean;
  newCwd?: string;
  newFs?: VFileSystem;
  isClear?: boolean;
  launchRepl?: 'python' | 'js' | 'nano' | 'htop' | null;
  nanoTarget?: string;
  openImportModal?: 'files' | 'paste' | 'url';
  openFilePath?: string;
  expandedCommand?: string;
  appliedSnippets?: string[];
  newEnv?: Record<string, string>;
  sourcePath?: string;
}

// Tokenize bash command line supporting single and double quotes
function tokenizeCommandLine(cmd: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inDoubleQuote = false;
  let inSingleQuote = false;

  for (let i = 0; i < cmd.length; i++) {
    const char = cmd[i];
    if (char === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    } else if (char === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
    } else if (char === ' ' && !inDoubleQuote && !inSingleQuote) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

// Split command line by operators (;, &&, or |) while respecting quoted strings
function splitByOperator(cmd: string, op: ';' | '&&' | '|'): string[] {
  const parts: string[] = [];
  let current = '';
  let inDoubleQuote = false;
  let inSingleQuote = false;

  for (let i = 0; i < cmd.length; i++) {
    const char = cmd[i];
    if (char === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      current += char;
    } else if (char === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      current += char;
    } else if (!inDoubleQuote && !inSingleQuote && op === '&&' && cmd.slice(i, i + 2) === '&&') {
      parts.push(current.trim());
      current = '';
      i++; // Skip second &
    } else if (!inDoubleQuote && !inSingleQuote && op === '|' && char === '|' && cmd[i + 1] !== '|' && cmd[i - 1] !== '|') {
      parts.push(current.trim());
      current = '';
    } else if (!inDoubleQuote && !inSingleQuote && op === ';' && char === ';') {
      parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function findUnquotedRedirection(cmd: string): {
  actualCmdStr: string;
  redirectFile: string | null;
  isAppend: boolean;
} {
  let inSingleQuote = false;
  let inDoubleQuote = false;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
    } else if (ch === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    } else if (!inSingleQuote && !inDoubleQuote && ch === '>') {
      const isAppend = cmd[i + 1] === '>';
      const actualCmdStr = cmd.slice(0, i).trim();
      const redirectFile = cmd.slice(i + (isAppend ? 2 : 1)).trim();
      return { actualCmdStr, redirectFile, isAppend };
    }
  }
  return { actualCmdStr: cmd, redirectFile: null, isAppend: false };
}

export function stripInlineComments(line: string): string {
  let inSingleQuote = false;
  let inDoubleQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
    } else if (ch === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
    } else if (ch === '#' && !inSingleQuote && !inDoubleQuote) {
      if (i === 0 || /\s/.test(line[i - 1])) {
        return line.slice(0, i).trim();
      }
    }
  }
  return line.trim();
}

export function preprocessCommandString(cmdStr: string): string {
  if (!cmdStr) return '';
  // 1. Join backslash line continuations: \ followed by optional whitespace and newline
  const joined = cmdStr.replace(/\\\r?\n\s*/g, ' ');

  // 2. Process line by line, stripping comment lines (# ...) and inline comments
  const rawLines = joined.split(/\r?\n/);
  const activeLines: string[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#')) {
      continue;
    }
    const stripped = stripInlineComments(rawLine);
    if (stripped) {
      activeLines.push(stripped);
    }
  }

  if (activeLines.length === 0) {
    return '';
  }

  return activeLines.join(' && ').trim();
}

export function parseAndExecuteCommand(
  cmdStr: string,
  cwd: string,
  fs: VFileSystem,
  installedPackages: string[],
  metrics?: LiveMetricsSnapshot,
  internalOpts?: { skipSnippetExpansion?: boolean; env?: Record<string, string>; stdin?: string }
): CommandResult {
  const sanitized = !internalOpts?.skipSnippetExpansion
    ? preprocessCommandString(cmdStr)
    : cmdStr.trim();

  if (!sanitized) {
    return { output: '' };
  }

  let currentEnv: Record<string, string> = internalOpts?.env || DEFAULT_SHELL_ENV;
  let effectiveCmd = sanitized;
  let appliedSnippets: string[] | undefined;

  if (!internalOpts?.skipSnippetExpansion) {
    const expansion = expandUserSnippetCommand(sanitized, fs, getConfiguredSnippetFiles());
    if (expansion.matchedNames.length > 0 && expansion.expanded) {
      effectiveCmd = expansion.expanded;
      appliedSnippets = expansion.matchedNames;
    }
  }

  const withExpansionMeta = (result: CommandResult): CommandResult => {
    if (!appliedSnippets || appliedSnippets.length === 0) {
      return result;
    }
    return {
      ...result,
      expandedCommand: effectiveCmd,
      appliedSnippets
    };
  };

  // -1. Handle POSIX heredoc blocks such as `cat << 'EOF' > file\n...\nEOF`
  const heredocMatch = effectiveCmd.match(
    /^cat\s+<<\s*['"]?([A-Za-z0-9_]+)['"]?\s*(>>?)\s*(\S+)\r?\n([\s\S]*?)\r?\n\1(?:\r?\n([\s\S]*))?$/
  );
  if (heredocMatch) {
    const marker = heredocMatch[1];
    const isAppend = heredocMatch[2] === '>>';
    const targetFile = heredocMatch[3];
    const bodyText = heredocMatch[4];
    const trailingCmd = (heredocMatch[5] || '').trim();
    const expandedTarget = targetFile.startsWith('~/')
      ? `/home/root/${targetFile.slice(2)}`
      : targetFile;
    const absPath = resolveAbsolutePath(cwd, expandedTarget);
    let nextContent = bodyText + '\n';
    if (isAppend) {
      const prevNode = getNode(fs, absPath);
      if (prevNode && prevNode.type === 'file') {
        nextContent = (prevNode.content || '') + nextContent;
      }
    }
    const writeRes = createFileNode(fs, cwd, expandedTarget, nextContent);
    if (writeRes.error) {
      return withExpansionMeta({ output: writeRes.error, isError: true });
    }
    let outMsg = `[wrote ${bodyText.length} bytes to ${expandedTarget} via <<${marker}]`;
    let nextFs = writeRes.fs;
    let nextCwd = cwd;
    let nextEnv = currentEnv;
    let hadErr = false;
    if (trailingCmd) {
      const trailRes = parseAndExecuteCommand(trailingCmd, nextCwd, nextFs, installedPackages, metrics, {
        skipSnippetExpansion: true,
        env: nextEnv
      });
      if (trailRes.output) outMsg += '\n' + trailRes.output;
      if (trailRes.newFs) nextFs = trailRes.newFs;
      if (trailRes.newCwd) nextCwd = trailRes.newCwd;
      if (trailRes.newEnv) nextEnv = trailRes.newEnv;
      if (trailRes.isError) hadErr = true;
    }
    return withExpansionMeta({
      output: outMsg,
      isError: hadErr,
      newFs: nextFs,
      newCwd: nextCwd,
      newEnv: nextEnv !== currentEnv ? nextEnv : undefined
    });
  }

  // 0. Handle semicolon sequencing: `cmd1; cmd2`
  const semiParts = splitByOperator(effectiveCmd, ';');
  if (semiParts.length > 1) {
    let accumulatedOutput = '';
    let currentFs = fs;
    let currentCwd = cwd;
    let workingEnv = currentEnv;
    let hadError = false;
    let pendingImportModal: 'files' | 'paste' | 'url' | undefined;
    let pendingOpenFilePath: string | undefined;

    for (const part of semiParts) {
      const res = parseAndExecuteCommand(part, currentCwd, currentFs, installedPackages, metrics, {
        skipSnippetExpansion: true,
        env: workingEnv
      });
      if (res.output) {
        accumulatedOutput += (accumulatedOutput ? '\n' : '') + res.output;
      }
      if (res.newFs) currentFs = res.newFs;
      if (res.newCwd) currentCwd = res.newCwd;
      if (res.newEnv) workingEnv = res.newEnv;
      if (res.isError) hadError = true;
      if (res.openImportModal) pendingImportModal = res.openImportModal;
      if (res.openFilePath) pendingOpenFilePath = res.openFilePath;
      if (res.launchRepl) {
        return withExpansionMeta({
          ...res,
          output: accumulatedOutput,
          newFs: currentFs,
          newCwd: currentCwd,
          newEnv: workingEnv !== currentEnv ? workingEnv : undefined,
          openImportModal: pendingImportModal,
          openFilePath: pendingOpenFilePath
        });
      }
    }
    return withExpansionMeta({
      output: accumulatedOutput,
      isError: hadError,
      newFs: currentFs,
      newCwd: currentCwd,
      newEnv: workingEnv !== currentEnv ? workingEnv : undefined,
      openImportModal: pendingImportModal,
      openFilePath: pendingOpenFilePath
    });
  }

  // 1. Handle command chaining: `cmd1 && cmd2`
  const andParts = splitByOperator(effectiveCmd, '&&');
  if (andParts.length > 1) {
    let accumulatedOutput = '';
    let currentFs = fs;
    let currentCwd = cwd;
    let workingEnv = currentEnv;
    let pendingImportModal: 'files' | 'paste' | 'url' | undefined;
    let pendingOpenFilePath: string | undefined;

    for (const part of andParts) {
      const res = parseAndExecuteCommand(part, currentCwd, currentFs, installedPackages, metrics, {
        skipSnippetExpansion: true,
        env: workingEnv
      });
      if (res.output) {
        accumulatedOutput += (accumulatedOutput ? '\n' : '') + res.output;
      }
      if (res.newFs) currentFs = res.newFs;
      if (res.newCwd) currentCwd = res.newCwd;
      if (res.newEnv) workingEnv = res.newEnv;
      if (res.openImportModal) pendingImportModal = res.openImportModal;
      if (res.openFilePath) pendingOpenFilePath = res.openFilePath;
      if (res.isError) {
        return withExpansionMeta({
          output: accumulatedOutput,
          isError: true,
          newFs: currentFs,
          newCwd: currentCwd,
          newEnv: workingEnv !== currentEnv ? workingEnv : undefined
        });
      }
      if (res.launchRepl) {
        return withExpansionMeta({
          ...res,
          output: accumulatedOutput,
          newFs: currentFs,
          newCwd: currentCwd,
          newEnv: workingEnv !== currentEnv ? workingEnv : undefined,
          openImportModal: pendingImportModal,
          openFilePath: pendingOpenFilePath
        });
      }
    }
    return withExpansionMeta({
      output: accumulatedOutput,
      newFs: currentFs,
      newCwd: currentCwd,
      newEnv: workingEnv !== currentEnv ? workingEnv : undefined,
      openImportModal: pendingImportModal,
      openFilePath: pendingOpenFilePath
    });
  }

  // 2. Handle pipes: `cmd1 | cmd2 | ... | cmdN`
  const pipeParts = splitByOperator(effectiveCmd, '|');
  if (pipeParts.length > 1) {
    let currentInput: string | undefined = internalOpts?.stdin;
    let currentFs = fs;
    let currentCwd = cwd;
    let currentEnvRef = currentEnv;

    for (let i = 0; i < pipeParts.length; i++) {
      const part = pipeParts[i].trim();
      const stepRes = parseAndExecuteCommand(part, currentCwd, currentFs, installedPackages, metrics, {
        skipSnippetExpansion: true,
        env: currentEnvRef,
        stdin: currentInput
      });
      if (stepRes.isError) {
        return withExpansionMeta(stepRes);
      }
      currentInput = stepRes.output;
      if (stepRes.newFs) currentFs = stepRes.newFs;
      if (stepRes.newCwd) currentCwd = stepRes.newCwd;
      if (stepRes.newEnv) currentEnvRef = stepRes.newEnv;
    }

    return withExpansionMeta({
      output: currentInput || '',
      newFs: currentFs,
      newCwd: currentCwd,
      newEnv: currentEnvRef !== currentEnv ? currentEnvRef : undefined
    });
  }

  // 2.5 Handle trailing background operator `&` (outside quotes, not `&&`)
  if (/[^&]\s*&\s*$/.test(effectiveCmd) && !internalOpts?.skipSnippetExpansion) {
    const cleanBgCmd = effectiveCmd.replace(/\s*&\s*$/, '').trim();
    const spawned = spawnBackgroundProcess(cleanBgCmd);
    return withExpansionMeta({
      output: `[1] ${spawned.pid} ${spawned.command} (running in background)`
    });
  }

  // 3. Handle Redirection: e.g. "echo hello > file.txt" or "echo hello >> file.txt" (outside quotes)
  const { actualCmdStr, redirectFile, isAppend } = findUnquotedRedirection(effectiveCmd);

  // Expand environment variables unless defining an alias/snippet macro
  const shouldExpandEnv = !/^alias\b/.test(actualCmdStr.trim());
  const expandedCmdStr = shouldExpandEnv
    ? expandShellVariables(actualCmdStr, currentEnv)
    : actualCmdStr;

  // Parse arguments with quotes preserved
  const args = tokenizeCommandLine(expandedCmdStr);
  const commandName = args[0];

  // If redirecting, intercept standard output and write into VFS
  if (redirectFile) {
    const runRes = executeBasicCommand(commandName, args.slice(1), cwd, fs, installedPackages, metrics, expandedCmdStr, currentEnv, internalOpts?.stdin);
    if (runRes.isError) {
      return withExpansionMeta(runRes);
    }

    const targetAbsPath = resolveAbsolutePath(cwd, redirectFile);
    let originalContent = '';
    const existingNode = getNode(fs, targetAbsPath);
    if (existingNode && existingNode.type === 'file') {
      originalContent = existingNode.content || '';
    }

    const newContent = isAppend 
      ? originalContent + runRes.output + '\n' 
      : runRes.output + '\n';

    const writeRes = createFileNode(fs, cwd, redirectFile, newContent);
    if (writeRes.error) {
      return withExpansionMeta({ output: writeRes.error, isError: true });
    }

    return withExpansionMeta({
      output: '',
      newFs: writeRes.fs,
      newEnv: runRes.newEnv
    });
  }

  return withExpansionMeta(
    executeBasicCommand(commandName, args.slice(1), cwd, fs, installedPackages, metrics, expandedCmdStr, currentEnv, internalOpts?.stdin)
  );
}

function executeBasicCommand(
  cmdName: string,
  args: string[],
  cwd: string,
  fs: VFileSystem,
  installedPackages: string[],
  metrics?: LiveMetricsSnapshot,
  rawLine?: string,
  env: Record<string, string> = DEFAULT_SHELL_ENV,
  stdin?: string
): CommandResult {
  // Handle inline variable assignment `VAR=VALUE`
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(cmdName)) {
    const eqIdx = cmdName.indexOf('=');
    const varName = cmdName.slice(0, eqIdx);
    let val = cmdName.slice(eqIdx + 1);
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    return {
      output: '',
      newEnv: { ...env, [varName]: val }
    };
  }

  switch (cmdName) {
    case 'help':
      return {
        output: `iSH Web Terminal - Available Standard Shell Commands:
  - ls [-la]     List directory contents
  - cd <path>    Change working directory
  - pwd          Print name of current/working directory
  - cat <file>   Concatenate and display file content
  - touch <file> Create an empty file or update timestamp
  - mkdir <dir>  Create a directory
  - rm [-rf]     Remove files or directories
  - echo <msg>   Print message (supports redirection: >, >>)
  - import [mode] Open Quick File Import Hub (modes: files | paste | url)
  - alias [k=v]  List or define persistent bash aliases in ~/.ish_snippets
  - unalias <k>  Remove a defined alias or macro shortcut
  - snippets     List active User Snippets & macros ('snippets edit' opens file)
  - uname [-a]   Print system information
  - uptime       Display system uptime
  - ps [aux]     List active running processes
  - kill <pid>   Terminate a process by PID
  - pkill <pat>  Terminate matching background processes
  - whoami       Print active user name (root)
  - clear        Clear the terminal screen
  - ping <host>  Simulate continuous ping to host
  - curl <url>   Simulate fetching content from a URL
  
Alpine Package Manager:
  - apk update              Update list of available packages
  - apk upgrade             Upgrade currently installed packages
  - apk add <package-name>  Install virtual packages (e.g., neofetch, htop, python3, fortune, figlet)
  - apk del <package-name>  Uninstall packages
  - apk info                List installed packages
  
Installed Utilities:
  - neofetch  Display logo and system specs (requires apk installation)
  - htop      Launch interactive processes viewer (requires apk installation)
  - python3   Launch Python REPL shell (requires apk installation)
  - fortune   Print an adage (requires apk installation)
  - figlet    Display large ASCII text (requires apk installation)

Cryptocurrency & Web3 Research:
  - wallet    MetaMask/Web3 wallet, portfolio, ERC-20 tokens, tx/block forensics & transfers
  - crypto    Market intel, cross-chain gas, BTC/EVM/SOL explorer, Keccak-256, ABI decode & BIP-39
  - cast      Foundry-compatible EVM CLI (block-number, gas-price, call, sig, keccak, from-wei)
`
      };

    case 'clear':
      return { output: '', isClear: true };

    case 'wallet':
    case 'metamask': {
      const sub = (args[0] || (cmdName === 'metamask' ? 'status' : 'connect')).toLowerCase();
      if (sub === 'help' || sub === '--help' || sub === '-h') {
        return {
          output: `MetaMask / Web3 Wallet CLI:
  wallet status              Show connected MetaMask address, chain, balance & $WALLET
  wallet connect [address]   Connect MetaMask extension, or link a 0x/BTC/SOL address directly
  wallet watch <address>     Link a Watch-Only address for live RPC balance & $WALLET
  wallet disconnect          Unlink active wallet and clear $WALLET shell variables
  wallet balance [address]   Query live on-chain balance via MetaMask / RPC
  wallet portfolio [0x_addr] Scan multi-chain EVM balances & ERC-20 token holdings
  wallet tokens [0x] [erc20] Query preset or custom ERC-20 contract balances
  wallet inspect <0x_addr>   EOA vs smart contract bytecode, EIP-55 checksum & nonce check
  wallet nonce [0x_addr]     Check confirmed vs pending transaction nonce
  wallet tx <hash> [chain]   Inspect live EVM tx receipt or Bitcoin TXID
  wallet block [ref] [chain] Inspect live EVM block header, gas utilization & baseFee
  wallet gas                 Cross-chain EVM Gwei + Bitcoin mempool sat/vB fee tracker
  wallet decode <0x_data>    Decode 4-byte EVM method selector & 32-byte ABI words
  wallet accounts [switch]   List accounts or trigger MetaMask account selector
  wallet chain <network>     Switch EVM chain (mainnet|base|arbitrum|optimism|polygon|bsc|sepolia)
  wallet sign <message>      Prompt MetaMask personal_sign cryptographic signature
  wallet rpc <method> [json] Run live JSON-RPC call (e.g. wallet rpc eth_blockNumber)
  wallet send <to> <amt|max> Send native ETH/POL/BNB or max sweep via MetaMask
  wallet auto-sweep <to>     Sweep ERC-20 tokens first, re-estimate gas, then send max native
  wallet transfer [to]       Open Transfer Funds panel (optionally prefilled)
  wallet env                 Print linked $WALLET / $METAMASK_ADDRESS shell variables
  wallet seeds               Open Seed Search & Local Vault

Tip: "metamask <cmd>" aliases "wallet <cmd>". Run "crypto --help" & "cast --help" for more.`
        };
      }

      if (sub === 'env') {
        const walletKeys = [
          'WALLET',
          'METAMASK_ADDRESS',
          'ETH_ADDRESS',
          'WALLET_PROVIDER',
          'WALLET_CHAIN',
          'WALLET_CHAIN_ID',
          'WALLET_SYMBOL',
          'WALLET_BALANCE',
          'EVM_RPC_URL'
        ];
        const lines = walletKeys
          .filter(k => Boolean(env[k]))
          .map(k => `  ${k.padEnd(18)}= ${env[k]}`);
        if (lines.length === 0) {
          return {
            output:
              'No wallet linked to shell environment yet.\nRun "wallet connect" or click "Connect Wallet" to link $WALLET and $METAMASK_ADDRESS.'
          };
        }
        return {
          output: `Linked Wallet Shell Variables:\n${lines.join('\n')}`
        };
      }

      if (sub === 'status') {
        if (!env.WALLET) {
          return {
            output:
              'No MetaMask or Web3 wallet connected yet.\nRun "wallet connect" or "metamask connect" to link your wallet.'
          };
        }
        return {
          output: [
            `Provider : ${env.WALLET_PROVIDER || 'Browser Wallet'}`,
            `Network  : ${env.WALLET_CHAIN || 'EVM'}${env.WALLET_CHAIN_ID ? ` (${env.WALLET_CHAIN_ID})` : ''}`,
            `Address  : ${env.WALLET}`,
            `Balance  : ${env.WALLET_BALANCE ? `${env.WALLET_BALANCE} ${env.WALLET_SYMBOL || ''}`.trim() : 'fetching...'}`,
            `Shell Env: $WALLET & $METAMASK_ADDRESS exported`
          ].join('\n')
        };
      }

      const isTransferSub =
        sub === 'transfer' ||
        sub === 'send' ||
        sub === 'sweep' ||
        sub === 'auto-sweep' ||
        sub === 'autosweep';
      const isSeedsSub = sub === 'seeds' || sub === 'seed' || sub === 'vault';
      const isConnectSub = sub === 'connect' || sub === 'watch' || sub === 'open' || sub === 'hub';
      if (!isTransferSub && !isSeedsSub && !isConnectSub) {
        return {
          output: `${cmdName}: unknown subcommand '${sub}'. Run 'wallet --help' for usage.`,
          isError: true
        };
      }
      const tab = isTransferSub ? 'transfer' : isSeedsSub ? 'seeds' : 'connect';
      const destArg = args[1] && !args[1].startsWith('-') ? args[1] : undefined;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('ish:open-wallet-modal', { detail: { tab, destAddress: destArg } })
        );
      }
      return {
        output:
          tab === 'transfer'
            ? `Opening Wallet Transfer Funds panel${destArg ? ` (destination: ${destArg})` : ''}...`
            : tab === 'seeds'
            ? 'Opening Seed Search & Local Vault...'
            : 'Opening Connect Wallet & MetaMask Hub...'
      };
    }

    case 'pwd':
      return { output: cwd };

    case 'cd': {
      let target = args[0] || '/root';
      if (target === '~') {
        target = '/home/root';
      } else if (target.startsWith('~/')) {
        target = `/home/root/${target.slice(2)}`;
      }
      const targetPath = resolveAbsolutePath(cwd, target);
      const node = getNode(fs, targetPath);
      if (!node) {
        return { output: `cd: can't cd to ${args[0] || '/root'}: No such file or directory`, isError: true };
      }
      if (node.type !== 'dir') {
        return { output: `cd: can't cd to ${args[0] || '/root'}: Not a directory`, isError: true };
      }
      return { output: '', newCwd: targetPath };
    }

    case 'ls': {
      const showAll = args.includes('-la') || args.includes('-a') || args.includes('-l');
      let target = '.';
      const filteredArgs = args.filter(a => !a.startsWith('-'));
      if (filteredArgs.length > 0) {
        target = filteredArgs[0];
      }

      const targetPath = resolveAbsolutePath(cwd, target);
      const node = getNode(fs, targetPath);
      if (!node) {
        return { output: `ls: ${target}: No such file or directory`, isError: true };
      }

      if (node.type === 'file') {
        return { output: node.name };
      }

      if (!node.children || node.children.length === 0) {
        return { output: '' };
      }

      // Read children info
      const listItems: string[] = [];
      const childrenNames = showAll 
        ? ['.', '..', ...node.children] 
        : node.children.filter(n => !n.startsWith('.'));

      for (const childName of childrenNames) {
        let childPath = targetPath;
        if (childName === '.') {
          childPath = targetPath;
        } else if (childName === '..') {
          const parts = targetPath.split('/').slice(0, -1);
          childPath = parts.join('/') || '/';
        } else {
          childPath = targetPath === '/' ? `/${childName}` : `${targetPath}/${childName}`;
        }

        const childNode = getNode(fs, childPath);
        if (childNode) {
          if (showAll) {
            const isDir = childNode.type === 'dir';
            const size = isDir ? 4096 : childNode.size;
            const mode = isDir ? 'drwxr-xr-x' : '-rw-r--r--';
            const dateStr = new Date(childNode.modifiedAt).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            });
            // colorize
            const coloredName = isDir 
              ? `\x1b[1;34m${childName}\x1b[0m` 
              : childPath.startsWith('/bin/') 
                ? `\x1b[1;32m${childName}\x1b[0m` 
                : childName;
            listItems.push(`${mode}   1 root     root     ${size.toString().padStart(6)} ${dateStr} ${coloredName}`);
          } else {
            const isDir = childNode.type === 'dir';
            const coloredName = isDir 
              ? `\x1b[1;34m${childName}\x1b[0m` 
              : childPath.startsWith('/bin/') 
                ? `\x1b[1;32m${childName}\x1b[0m` 
                : childName;
            listItems.push(coloredName);
          }
        }
      }

      return {
        output: showAll ? listItems.join('\n') : listItems.join('  ')
      };
    }

    case 'll': // Alias
      return executeBasicCommand('ls', ['-la'], cwd, fs, installedPackages, metrics);

    case 'cat': {
      if (args.length === 0 || (args.length === 1 && args[0] === '-')) {
        if (stdin !== undefined) {
          return { output: stdin };
        }
        return { output: 'cat: missing filename', isError: true };
      }
      const outChunks: string[] = [];
      for (const target of args) {
        if (target === '-') {
          if (stdin !== undefined) outChunks.push(stdin);
          continue;
        }
        const expanded = target === '~' ? '/home/root' : target.startsWith('~/') ? `/home/root/${target.slice(2)}` : target;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) {
          return { output: `cat: ${target}: No such file or directory`, isError: true };
        }
        if (node.type === 'dir') {
          return { output: `cat: ${target}: Is a directory`, isError: true };
        }
        outChunks.push(node.content || '');
      }
      return { output: outChunks.join('\n') };
    }

    case 'head': {
      let lineCount = 10;
      let fileTarget: string | null = null;
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-n' && args[i + 1]) {
          lineCount = parseInt(args[i + 1], 10) || 10;
          i++;
        } else if (a.startsWith('-n')) {
          lineCount = parseInt(a.slice(2), 10) || 10;
        } else if (/^-\d+$/.test(a)) {
          lineCount = parseInt(a.slice(1), 10) || 10;
        } else if (!a.startsWith('-')) {
          fileTarget = a;
        }
      }

      let textToSlice = '';
      if (fileTarget && fileTarget !== '-') {
        const expanded = fileTarget === '~' ? '/home/root' : fileTarget.startsWith('~/') ? `/home/root/${fileTarget.slice(2)}` : fileTarget;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) {
          return { output: `head: ${fileTarget}: No such file or directory`, isError: true };
        }
        if (node.type === 'dir') {
          return { output: `head: ${fileTarget}: Is a directory`, isError: true };
        }
        textToSlice = node.content || '';
      } else if (stdin !== undefined) {
        textToSlice = stdin;
      } else {
        return { output: '' };
      }

      const lines = textToSlice.split('\n');
      return { output: lines.slice(0, lineCount).join('\n') };
    }

    case 'tail': {
      let lineCount = 10;
      let fileTarget: string | null = null;
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-n' && args[i + 1]) {
          lineCount = parseInt(args[i + 1], 10) || 10;
          i++;
        } else if (a.startsWith('-n')) {
          lineCount = parseInt(a.slice(2), 10) || 10;
        } else if (/^-\d+$/.test(a)) {
          lineCount = parseInt(a.slice(1), 10) || 10;
        } else if (!a.startsWith('-')) {
          fileTarget = a;
        }
      }

      let textToSlice = '';
      if (fileTarget && fileTarget !== '-') {
        const expanded = fileTarget === '~' ? '/home/root' : fileTarget.startsWith('~/') ? `/home/root/${fileTarget.slice(2)}` : fileTarget;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) {
          return { output: `tail: ${fileTarget}: No such file or directory`, isError: true };
        }
        if (node.type === 'dir') {
          return { output: `tail: ${fileTarget}: Is a directory`, isError: true };
        }
        textToSlice = node.content || '';
      } else if (stdin !== undefined) {
        textToSlice = stdin;
      } else {
        return { output: '' };
      }

      const lines = textToSlice.split('\n');
      return { output: lines.slice(-lineCount).join('\n') };
    }

    case 'grep': {
      let pattern = '';
      let fileTarget: string | null = null;
      let ignoreCase = false;
      let invert = false;
      let countOnly = false;

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-i' || a === '--ignore-case') ignoreCase = true;
        else if (a === '-v' || a === '--invert-match') invert = true;
        else if (a === '-c' || a === '--count') countOnly = true;
        else if (a.startsWith('-')) {
          if (a.includes('i')) ignoreCase = true;
          if (a.includes('v')) invert = true;
          if (a.includes('c')) countOnly = true;
        } else if (!pattern) {
          pattern = a;
        } else if (!fileTarget) {
          fileTarget = a;
        }
      }

      let sourceText = '';
      if (fileTarget && fileTarget !== '-') {
        const expanded = fileTarget === '~' ? '/home/root' : fileTarget.startsWith('~/') ? `/home/root/${fileTarget.slice(2)}` : fileTarget;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) {
          return { output: `grep: ${fileTarget}: No such file or directory`, isError: true };
        }
        sourceText = node.content || '';
      } else if (stdin !== undefined) {
        sourceText = stdin;
      } else {
        return { output: '' };
      }

      const lines = sourceText.split('\n');
      const matched = lines.filter(l => {
        const match = ignoreCase
          ? l.toLowerCase().includes(pattern.toLowerCase())
          : l.includes(pattern);
        return invert ? !match : match;
      });

      if (countOnly) {
        return { output: String(matched.length) };
      }
      return { output: matched.join('\n') };
    }

    case 'wc': {
      const countLines = args.includes('-l');
      const countWords = args.includes('-w');
      const countChars = args.includes('-c') || args.includes('-m');
      const fileTarget = args.find(a => !a.startsWith('-'));

      let sourceText = '';
      if (fileTarget && fileTarget !== '-') {
        const expanded = fileTarget === '~' ? '/home/root' : fileTarget.startsWith('~/') ? `/home/root/${fileTarget.slice(2)}` : fileTarget;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) {
          return { output: `wc: ${fileTarget}: No such file or directory`, isError: true };
        }
        sourceText = node.content || '';
      } else if (stdin !== undefined) {
        sourceText = stdin;
      } else {
        return { output: '' };
      }

      const numLines = sourceText ? sourceText.split('\n').length - (sourceText.endsWith('\n') ? 1 : 0) : 0;
      const numWords = sourceText ? (sourceText.trim().match(/\S+/g) || []).length : 0;
      const numBytes = sourceText ? new TextEncoder().encode(sourceText).length : 0;

      if (countLines && !countWords && !countChars) {
        return { output: `${String(numLines).padStart(7)}${fileTarget ? ` ${fileTarget}` : ''}` };
      }
      if (countWords && !countLines && !countChars) {
        return { output: `${String(numWords).padStart(7)}${fileTarget ? ` ${fileTarget}` : ''}` };
      }
      if (countChars && !countLines && !countWords) {
        return { output: `${String(numBytes).padStart(7)}${fileTarget ? ` ${fileTarget}` : ''}` };
      }
      return {
        output: `${String(numLines).padStart(7)} ${String(numWords).padStart(7)} ${String(numBytes).padStart(7)}${fileTarget ? ` ${fileTarget}` : ''}`
      };
    }

    case 'sort': {
      const reverse = args.includes('-r');
      const numeric = args.includes('-n');
      const unique = args.includes('-u');
      const fileTarget = args.find(a => !a.startsWith('-'));

      let sourceText = '';
      if (fileTarget && fileTarget !== '-') {
        const expanded = fileTarget === '~' ? '/home/root' : fileTarget.startsWith('~/') ? `/home/root/${fileTarget.slice(2)}` : fileTarget;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) return { output: `sort: ${fileTarget}: No such file or directory`, isError: true };
        sourceText = node.content || '';
      } else if (stdin !== undefined) {
        sourceText = stdin;
      }

      let lines = sourceText.split('\n').filter(l => l.length > 0);
      if (unique) lines = Array.from(new Set(lines));
      lines.sort((a, b) => {
        if (numeric) {
          const na = parseFloat(a) || 0;
          const nb = parseFloat(b) || 0;
          return reverse ? nb - na : na - nb;
        }
        return reverse ? b.localeCompare(a) : a.localeCompare(b);
      });
      return { output: lines.join('\n') };
    }

    case 'uniq': {
      const count = args.includes('-c');
      const fileTarget = args.find(a => !a.startsWith('-'));
      let sourceText = '';
      if (fileTarget && fileTarget !== '-') {
        const expanded = fileTarget === '~' ? '/home/root' : fileTarget.startsWith('~/') ? `/home/root/${fileTarget.slice(2)}` : fileTarget;
        const targetPath = resolveAbsolutePath(cwd, expanded);
        const node = getNode(fs, targetPath);
        if (!node) return { output: `uniq: ${fileTarget}: No such file or directory`, isError: true };
        sourceText = node.content || '';
      } else if (stdin !== undefined) {
        sourceText = stdin;
      }

      const lines = sourceText.split('\n');
      const result: string[] = [];
      let prev = '';
      let countNum = 0;
      for (let i = 0; i < lines.length; i++) {
        const cur = lines[i];
        if (i === 0) {
          prev = cur;
          countNum = 1;
        } else if (cur === prev) {
          countNum++;
        } else {
          result.push(count ? `${String(countNum).padStart(7)} ${prev}` : prev);
          prev = cur;
          countNum = 1;
        }
      }
      if (lines.length > 0) {
        result.push(count ? `${String(countNum).padStart(7)} ${prev}` : prev);
      }
      return { output: result.join('\n') };
    }

    case 'touch': {
      if (args.length === 0) {
        return { output: 'touch: missing filename', isError: true };
      }
      let nextFs = fs;
      for (const target of args) {
        const res = createFileNode(nextFs, cwd, target, '');
        if (res.error) {
          return { output: res.error, isError: true };
        }
        nextFs = res.fs;
      }
      return { output: '', newFs: nextFs };
    }

    case 'mkdir': {
      const createParents = args.includes('-p');
      const dirTargets = args.filter(a => !a.startsWith('-'));
      if (dirTargets.length === 0) {
        return { output: 'mkdir: missing directory name', isError: true };
      }
      let nextFs = fs;
      for (const target of dirTargets) {
        if (createParents) {
          const absTarget = resolveAbsolutePath(cwd, target);
          const res = ensureDirRecursive(nextFs, absTarget, true);
          if (res.error) {
            return { output: res.error, isError: true };
          }
          nextFs = res.fs;
        } else {
          const res = createDirNode(nextFs, cwd, target);
          if (res.error) {
            return { output: res.error, isError: true };
          }
          nextFs = res.fs;
        }
      }
      return { output: '', newFs: nextFs };
    }

    case 'rm': {
      if (args.length === 0) {
        return { output: 'rm: missing operand', isError: true };
      }
      const isRecursive = args.some(a => a === '-rf' || a === '-fr' || a === '-r' || a === '-R' || a === '-f');
      const filteredArgs = args.filter(a => !a.startsWith('-'));
      if (filteredArgs.length === 0) {
        return { output: 'rm: missing operand', isError: true };
      }
      let currentFs = fs;
      const errors: string[] = [];
      let mutated = false;
      for (const target of filteredArgs) {
        const res = deleteNode(currentFs, cwd, target, isRecursive);
        if (res.error) {
          errors.push(res.error);
        } else {
          currentFs = res.fs;
          mutated = true;
        }
      }
      if (errors.length > 0) {
        return { output: errors.join('\n'), isError: true, newFs: mutated ? currentFs : undefined };
      }
      return { output: '', newFs: currentFs };
    }

    case 'echo': {
      let text = args.join(' ');
      if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
        text = text.slice(1, -1);
      }
      return { output: text };
    }

    case 'uname': {
      if (args.includes('-a')) {
        const hostName = (getNode(fs, '/etc/hostname')?.content || 'ish-alpine').trim() || 'ish-alpine';
        return { output: `Linux ${hostName} 4.19.0-ish-x86_64 #1 SMP PREEMPT Wed May 20 12:20:01 UTC 2026 i686 GNU/Linux` };
      }
      return { output: 'Linux' };
    }

    case 'whoami':
      return { output: env?.USER || 'root' };

    case 'uptime': {
      const upSec = metrics?.uptimeSeconds ?? 5040;
      const hrs = Math.floor(upSec / 3600);
      const mins = Math.floor((upSec % 3600) / 60);
      const timeNow = new Date().toTimeString().slice(0, 8);
      const loads = (metrics?.loadAvg ?? [0.05, 0.03, 0.01]).map(n => n.toFixed(2)).join(', ');
      return { output: ` ${timeNow} up ${hrs}:${String(mins).padStart(2, '0')},  1 user,  load average: ${loads}` };
    }

    case 'free': {
      const total = metrics?.memoryTotalMb ?? 512;
      const used = Math.round(metrics?.memoryUsedMb ?? 132);
      const buffCache = 34;
      const shared = 8;
      const freeMem = Math.max(12, total - used - buffCache);
      const avail = Math.max(freeMem, total - used);
      const swapTotal = metrics?.swapTotalMb ?? 128;
      const swapUsed = Math.round(metrics?.swapUsedMb ?? 4);
      const swapFree = Math.max(0, swapTotal - swapUsed);
      const pad = (val: number) => String(val).padStart(11);

      return {
        output: `               total        used        free      shared  buff/cache   available
Mem:     ${pad(total)}${pad(used)}${pad(freeMem)}${pad(shared)}${pad(buffCache)}${pad(avail)}
Swap:    ${pad(swapTotal)}${pad(swapUsed)}${pad(swapFree)}`
      };
    }

    case 'ps': {
      const cpuPct = metrics?.cpu ?? 6.4;
      return {
        output: formatPsOutput(cpuPct)
      };
    }

    case 'kill': {
      const pidTokens = args.filter(a => !a.startsWith('-'));
      if (pidTokens.length === 0) {
        return { output: 'kill: usage: kill [-9] <pid...>', isError: true };
      }
      const isForce = args.includes('-9') || args.includes('-KILL') || args.includes('-SIGKILL');
      const messages: string[] = [];
      let hadError = false;
      for (const tok of pidTokens) {
        const pidNum = parseInt(tok, 10);
        if (Number.isNaN(pidNum) || pidNum <= 0) {
          messages.push(`kill: invalid pid '${tok}'`);
          hadError = true;
          continue;
        }
        const killRes = killProcessByPid(pidNum, isForce);
        if (!killRes.ok) {
          messages.push(killRes.error || `kill: failed on PID ${pidNum}`);
          hadError = true;
        } else if (killRes.killed) {
          messages.push(
            `Sent ${isForce ? 'SIGKILL' : 'SIGTERM'} to PID ${killRes.killed.pid} (${killRes.killed.command})`
          );
        }
      }
      return { output: messages.join('\n'), isError: hadError };
    }

    case 'pkill': {
      const patternTokens = args.filter(a => !a.startsWith('-'));
      if (patternTokens.length === 0) {
        return { output: 'pkill: missing process pattern', isError: true };
      }
      const pkillRes = killProcessesByPattern(patternTokens.join(' '));
      if (pkillRes.error) {
        return { output: pkillRes.error, isError: true };
      }
      return {
        output: pkillRes.killed
          .map(p => `Terminated PID ${p.pid} (${p.command})`)
          .join('\n')
      };
    }

    case 'df': {
      const nodeCount = Object.keys(fs).length;
      const usedMb = Math.max(18, Math.round(14 + nodeCount * 0.35 + installedPackages.length * 4.2));
      const totalMb = 2048;
      const availMb = Math.max(128, totalMb - usedMb);
      const pct = Math.max(1, Math.round((usedMb / totalMb) * 100));
      return {
        output: `Filesystem                Size      Used Available Use% Mounted on
overlayfs                 2.0G     ${usedMb}M     ${availMb}M   ${pct}% /
tmpfs                   256.0M      4.0M    252.0M   2% /tmp
devtmpfs                 10.0M         0     10.0M   0% /dev
proc                         0         0         0   0% /proc`
      };
    }

    case 'mount': {
      return {
        output: `overlayfs on / type fakefs (rw,relatime)
proc on /proc type proc (rw,nosuid,nodev,noexec)
tmpfs on /tmp type tmpfs (rw,nosuid,nodev)
devpts on /dev/pts type devpts (rw,mode=620)`
      };
    }

    case 'ping': {
      if (args.length === 0) {
        return { output: 'ping: missing host', isError: true };
      }
      const host = args[0];
      return {
        output: `PING ${host} (8.8.8.8): 56 data bytes
64 bytes from 8.8.8.8: seq=0 ttl=56 time=12.4 ms
64 bytes from 8.8.8.8: seq=1 ttl=56 time=11.8 ms
64 bytes from 8.8.8.8: seq=2 ttl=56 time=14.1 ms
64 bytes from 8.8.8.8: seq=3 ttl=56 time=11.2 ms
64 bytes from 8.8.8.8: seq=4 ttl=56 time=13.0 ms

--- ${host} ping statistics ---
5 packets transmitted, 5 packets received, 0% packet loss
round-trip min/avg/max = 11.2/12.5/14.1 ms`
      };
    }

    case 'curl': {
      if (args.length === 0) {
        return { output: 'curl: no URL specified', isError: true };
      }
      const rawCmd = args.join(' ');
      const isHeadOnly = args.includes('-I') || args.includes('--head');
      const targetUrl = args.find(a => a.startsWith('http://') || a.startsWith('https://')) || args[args.length - 1] || 'scanme.nmap.org';

      if (isHeadOnly) {
        return {
          output: `HTTP/2 200 OK
date: Sat, 25 Oct 2026 21:00:00 GMT
server: Apache/2.4.52 (Ubuntu)
strict-transport-security: max-age=63072000; includeSubDomains; preload
x-frame-options: SAMEORIGIN
x-content-type-options: nosniff
content-security-policy: default-src 'self'
content-type: text/html; charset=UTF-8`
        };
      }

      if (rawCmd.includes('mempool.space')) {
        if (rawCmd.includes('fees/recommended')) {
          return {
            output: `{\n  "fastestFee": 18,\n  "halfHourFee": 14,\n  "hourFee": 11,\n  "economyFee": 6,\n  "minimumFee": 2\n}`
          };
        }
        return {
          output: `{\n  "count": 42819,\n  "vsize": 68421054,\n  "total_fee": 914203812,\n  "fee_histogram": [[24.5, 4120300], [14.2, 8491020], [6.1, 18290410]]\n}`
        };
      }

      if (rawCmd.includes('solana.com') || rawCmd.includes('getSlot') || rawCmd.includes('getEpochInfo') || rawCmd.includes('getBalance')) {
        if (rawCmd.includes('getEpochInfo')) {
          return {
            output: `{\n  "jsonrpc": "2.0",\n  "result": {\n    "absoluteSlot": 304819244,\n    "blockHeight": 283104912,\n    "epoch": 705,\n    "slotIndex": 259244,\n    "slotsInEpoch": 432000,\n    "transactionCount": 348912041920\n  },\n  "id": 1\n}`
          };
        }
        if (rawCmd.includes('getBalance')) {
          return {
            output: `{\n  "jsonrpc": "2.0",\n  "result": {\n    "context": { "apiVersion": "2.0.14", "slot": 304819248 },\n    "value": 4829104200\n  },\n  "id": 1\n}`
          };
        }
        return {
          output: `{\n  "jsonrpc": "2.0",\n  "result": 304819244,\n  "id": 1\n}`
        };
      }

      if (rawCmd.includes('blockchain.info')) {
        return {
          output: `{\n  "hash": "000000000000000000021a89c910283019283019283019283019283019283019",\n  "time": 1729891200,\n  "block_index": 840120,\n  "height": 840120,\n  "txIndexes": [892019, 892020, 892021],\n  "mrkl_root": "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"\n}`
        };
      }

      if (rawCmd.includes('cloudflare-eth.com') || rawCmd.includes('eth_blockNumber') || rawCmd.includes('eth_gasPrice') || rawCmd.includes('eth_call')) {
        if (rawCmd.includes('eth_call')) {
          return {
            output: `{\n  "jsonrpc": "2.0",\n  "id": 1,\n  "result": "0x00000000000000000000000000000000000000000000000000000c6f3a8f4000"\n}`
          };
        }
        if (rawCmd.includes('eth_gasPrice')) {
          return {
            output: `{\n  "jsonrpc": "2.0",\n  "id": 1,\n  "result": "0x4a817c800"\n}`
          };
        }
        return {
          output: `{\n  "jsonrpc": "2.0",\n  "id": 1,\n  "result": "0x13df420"\n}`
        };
      }

      return {
        output: `*   Trying 142.250.190.46:443...
* Connected to ${targetUrl} (142.250.190.46) port 443 (#0)
* ALPN, offering h2
* ALPN, offering http/1.1
* TLSv1.3 (OUT), TLS handshake, Client hello (1):
* TLSv1.3 (IN), TLS handshake, Server hello (2):
* TLSv1.3 (IN), TLS handshake, Encrypted Extensions (8):
* TLSv1.3 (IN), TLS handshake, Certificate (11):
* TLSv1.3 (IN), TLS handshake, CERT verify (15):
* TLSv1.3 (IN), TLS handshake, Finished (20):
* SSL connection using TLSv1.3 / AEAD-AES256-GCM-SHA384
* Server certificate:
*  subject: CN=*.google.com
*  start date: Jun 10 00:00:00 2026 GMT
*  expire date: Sep 02 00:00:00 2026 GMT
*  issuer: C=US; O=Google Trust Services; CN=GTS CA 1C3

> GET / HTTP/1.1
> Host: ${targetUrl}
> User-Agent: curl/8.5.0
> Accept: */*
> 
< HTTP/1.1 200 OK
< Date: Sat, 04 Jul 2026 22:52:52 GMT
< Content-Type: text/html; charset=UTF-8
< Content-Length: 154
< Connection: keep-alive
< 
<!DOCTYPE html><html><head><title>iSH Simulated Fetch</title></head><body><h1>Simulated Alpine Curl Response</h1><p>Successfully fetched ${targetUrl}</p></body></html>`
      };
    }

    // apk Package Manager simulation
    case 'apk': {
      if (args.length === 0) {
        return { output: 'apk: missing action. Type "help" for usage.' };
      }
      const action = args.find(a => !a.startsWith('-'));
      if (!action) {
        return { output: 'apk: missing action. Type "help" for usage.' };
      }
      const actionIdx = args.indexOf(action);
      const actionArgs = actionIdx >= 0 ? args.slice(actionIdx + 1) : [];
      const updateCacheFlag = args.includes('-U') || args.includes('--update-cache') || args.includes('--no-cache');

      if (action === 'update') {
        const releaseRaw = (getNode(fs, '/etc/alpine-release')?.content || '3.19.1').trim();
        const isAlpine314 = releaseRaw.startsWith('3.14');
        const branch = isAlpine314 ? 'v3.14' : 'v3.19';
        const verTag = isAlpine314 ? '3.14.8' : '3.19.1';
        return {
          output: `fetch http://dl-cdn.alpinelinux.org/alpine/${branch}/main/x86/APKINDEX.tar.gz
fetch http://dl-cdn.alpinelinux.org/alpine/${branch}/community/x86/APKINDEX.tar.gz
${branch === 'v3.14' ? 'v3.14.8-64-g19d2b07e12' : 'v3.19.1-103-g26d6a80436'} [http://dl-cdn.alpinelinux.org/alpine/${branch}/main]
${branch === 'v3.14' ? 'v3.14.8-41-g8a91c34f09' : 'v3.19.1-98-g2c19e51921'} [http://dl-cdn.alpinelinux.org/alpine/${branch}/community]
OK: ${verTag === '3.14.8' ? '14920' : '20436'} distinct packages available`
        };
      } else if (action === 'search') {
        const isExact = actionArgs.includes('-e') || actionArgs.includes('--exact') || args.includes('-e') || args.includes('--exact');
        const isVerbose = actionArgs.includes('-v') || actionArgs.includes('--verbose') || args.includes('-v') || args.includes('--verbose');
        const queryTerms = actionArgs.filter(p => !p.startsWith('-'));

        if (queryTerms.length === 0) {
          const lines = INITIAL_PACKAGES.map(p => 
            isVerbose ? `${p.name}-${p.version} - ${p.description}` : `${p.name}-${p.version}`
          );
          return { output: lines.join('\n') };
        }

        const results: string[] = [];
        const seen = new Set<string>();

        for (const term of queryTerms) {
          const lowerTerm = term.toLowerCase();
          
          if (isExact) {
            const exactMatch = INITIAL_PACKAGES.find(p => p.name.toLowerCase() === lowerTerm);
            if (exactMatch && !seen.has(exactMatch.name)) {
              seen.add(exactMatch.name);
              results.push(isVerbose ? `${exactMatch.name}-${exactMatch.version} - ${exactMatch.description}` : `${exactMatch.name}-${exactMatch.version}`);
              continue;
            }
            if (BUNDLE_ALIASES[lowerTerm]) {
              const aliases = BUNDLE_ALIASES[lowerTerm];
              for (const aliasPkg of aliases) {
                const match = INITIAL_PACKAGES.find(p => p.name.toLowerCase() === aliasPkg.toLowerCase());
                if (match && !seen.has(term)) {
                  seen.add(term);
                  results.push(isVerbose ? `${term}-${match.version} - ${match.description}` : `${term}-${match.version}`);
                  break;
                }
              }
            }
          } else {
            const matches = INITIAL_PACKAGES.filter(p => 
              p.name.toLowerCase().includes(lowerTerm) || p.description.toLowerCase().includes(lowerTerm)
            );
            for (const m of matches) {
              if (!seen.has(m.name)) {
                seen.add(m.name);
                results.push(isVerbose ? `${m.name}-${m.version} - ${m.description}` : `${m.name}-${m.version}`);
              }
            }
          }
        }

        return { output: results.join('\n') };
      } else if (action === 'upgrade') {
        const bumpPkgVersion = (ver: string): string => {
          const revMatch = ver.match(/^(.*-r)(\d+)$/);
          if (revMatch) {
            return `${revMatch[1]}${parseInt(revMatch[2], 10) + 1}`;
          }
          return `${ver}-r1`;
        };

        const upgradeEntries: Array<{ name: string; from: string; to: string }> = [
          { name: 'musl', from: '1.2.4_git20230717-r4', to: '1.2.4_git20230717-r6' },
          { name: 'busybox', from: '1.36.1-r4', to: '1.36.1-r15' },
          { name: 'apk-tools', from: '2.14.0-r2', to: '2.14.0-r5' }
        ];

        installedPackages.forEach(pkgName => {
          if (upgradeEntries.some(e => e.name === pkgName)) return;
          const meta = INITIAL_PACKAGES.find(p => p.name === pkgName);
          const currentVer = meta?.version || '1.0.0-r0';
          upgradeEntries.push({
            name: pkgName,
            from: currentVer,
            to: bumpPkgVersion(currentVer)
          });
        });

        const fetchPrefix = updateCacheFlag
          ? `fetch http://dl-cdn.alpinelinux.org/alpine/v3.19/main/x86/APKINDEX.tar.gz\nfetch http://dl-cdn.alpinelinux.org/alpine/v3.19/community/x86/APKINDEX.tar.gz\n`
          : '';
        const upgradeLines = upgradeEntries
          .map(
            (entry, idx) =>
              `(${idx + 1}/${upgradeEntries.length}) Upgrading ${entry.name} (${entry.from} -> ${entry.to})`
          )
          .join('\n');
        const totalPackages = installedPackages.length + 14;
        const totalMib = Math.max(18, Math.round(16 + installedPackages.length * 1.5));

        return {
          output: `${fetchPrefix}${upgradeLines}\nExecuting busybox-1.36.1-r15.trigger\nOK: ${totalMib} MiB in ${totalPackages} packages`,
          newFs: fs
        };
      } else if (action === 'add') {
        const rawPkgNames = actionArgs.filter(p => !p.startsWith('-'));
        if (rawPkgNames.length === 0) {
          return { output: 'apk add: missing package name', isError: true };
        }
        
        const resolvedPkgs: string[] = [];
        const bundleNotes: string[] = [];

        rawPkgNames.forEach(raw => {
          const lower = raw.toLowerCase();
          if (BUNDLE_ALIASES[lower]) {
            const constituent = BUNDLE_ALIASES[lower];
            bundleNotes.push(`Resolving bundle '${raw}' -> [${constituent.join(', ')}]`);
            resolvedPkgs.push(...constituent);
          } else {
            resolvedPkgs.push(raw);
          }
        });

        const uniquePkgs = Array.from(new Set(resolvedPkgs));
        const pkgsToAdd = uniquePkgs.join(', ');
        const progressLines = uniquePkgs.map((pkg, idx) => `(${idx + 1}/${uniquePkgs.length}) Installing ${pkg}...`).join('\n');
        const notesStr = bundleNotes.length > 0 ? `${bundleNotes.join('\n')}\n` : '';
        const fetchPrefix = updateCacheFlag
          ? `fetch http://dl-cdn.alpinelinux.org/alpine/v3.19/main/x86/APKINDEX.tar.gz\nfetch http://dl-cdn.alpinelinux.org/alpine/v3.19/community/x86/APKINDEX.tar.gz\n`
          : '';

        return {
          output: `${fetchPrefix}${notesStr}${progressLines}\nExecuting busybox-1.36.1-r4.trigger\nOK: ${pkgsToAdd} installed successfully.`,
          newFs: fs
        };
      } else if (action === 'del') {
        const rawPkgNames = actionArgs.filter(p => !p.startsWith('-'));
        if (rawPkgNames.length === 0) {
          return { output: 'apk del: missing package name', isError: true };
        }
        const uniquePkgs = Array.from(new Set(rawPkgNames));
        const purgeLines = uniquePkgs
          .map((pkg, idx) => `(${idx + 1}/${uniquePkgs.length}) Purging ${pkg}...`)
          .join('\n');
        return {
          output: `${purgeLines}\nOK: ${uniquePkgs.join(', ')} uninstalled.`
        };
      } else if (action === 'info') {
        return {
          output: `Installed packages:\n  busybox (1.36.1-r4)\n  alpine-baselayout (3.4.3-r2)\n  apk-tools (2.14.0-r2)\n  curl (8.5.0-r0)\n${installedPackages.map(p => `  ${p}`).join('\n')}`
        };
      } else {
        return { output: `apk: unknown action '${action}'`, isError: true };
      }
    }

    // Cybersecurity: Network Reconnaissance & Port Scanning
    case 'nmap': {
      if (!installedPackages.includes('nmap')) {
        return { output: 'sh: nmap: not found (Try: apk add nmap or apk add recon)', isError: true };
      }
      const isTcpConnect = args.includes('-sT');
      let topPortsCount = 0;
      let target = '';

      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '--top-ports' && args[i + 1]) {
          topPortsCount = parseInt(args[i + 1], 10) || 20;
          i++;
        } else if (a.startsWith('--top-ports=')) {
          topPortsCount = parseInt(a.slice(12), 10) || 20;
        } else if (a === '-p' && args[i + 1]) {
          i++;
        } else if (!a.startsWith('-')) {
          target = a;
        }
      }

      if (!target) target = '127.0.0.1';

      const scanDate = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const isLocalhost = target === '127.0.0.1' || target === 'localhost' || target === '::1';

      if (isLocalhost) {
        const closedCount = topPortsCount > 0 ? Math.max(1, topPortsCount - 2) : 998;
        const scanTypeNote = isTcpConnect ? 'conn-refused' : 'reset';

        return {
          output: `Starting Nmap 7.94 ( https://nmap.org ) at ${scanDate} UTC
Nmap scan report for localhost (${target})
Host is up (0.000085s latency).
Not shown: ${closedCount} closed tcp ports (${scanTypeNote})
PORT     STATE SERVICE
22/tcp   open  ssh
80/tcp   open  http

Nmap done: 1 IP address (1 host up) scanned in 0.08 seconds`
        };
      }

      const resolvedIp = target === 'scanme.nmap.org' ? '45.33.32.156' : '93.184.216.34';
      const closedCount = topPortsCount > 0 ? Math.max(1, topPortsCount - 3) : 996;
      return {
        output: `Starting Nmap 7.94 ( https://nmap.org ) at ${scanDate} UTC
Nmap scan report for ${target} (${resolvedIp})
Host is up (0.012s latency).
rDNS record for ${resolvedIp}: ${target}
Not shown: ${closedCount} closed tcp ports (reset)
PORT     STATE SERVICE    VERSION
22/tcp   open  ssh        OpenSSH 9.6 (protocol 2.0)
80/tcp   open  http       nginx 1.24.0 (Alpine Linux)
443/tcp  open  ssl/https  nginx 1.24.0 (TLS 1.3)
8080/tcp open  http-proxy Apache Tomcat/9.0.83
MAC Address: 52:54:00:12:34:56 (QEMU Virtual Network Interface)
Device type: general purpose
Running: Linux 4.X|5.X
OS CPE: cpe:/o:linux:linux_kernel:5.4
OS details: Linux 4.19 - 5.15

Nmap done: 1 IP address (1 host up) scanned in 1.48 seconds`
      };
    }

    // Cybersecurity: Packet Analyzer & Sniffer
    case 'tcpdump': {
      if (!installedPackages.includes('tcpdump')) {
        return { output: 'sh: tcpdump: not found (Try: apk add tcpdump or apk add recon)', isError: true };
      }
      return {
        output: `tcpdump: verbose output suppressed, use -v[v]... for full protocol decode
listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes
20:55:01.402910 IP 192.168.1.105.54120 > 93.184.216.34.443: Flags [S], seq 19028401, win 64240, length 0
20:55:01.415024 IP 93.184.216.34.443 > 192.168.1.105.54120: Flags [S.], seq 88910402, ack 19028402, win 65535, length 0
20:55:01.415102 IP 192.168.1.105.54120 > 93.184.216.34.443: Flags [.], ack 1, win 64240, length 0
20:55:01.418290 IP 192.168.1.105.54120 > 93.184.216.34.443: Flags [P.], seq 1:518, ack 1, win 64240: TLSv1.3 Client Hello
20:55:01.431001 IP 93.184.216.34.443 > 192.168.1.105.54120: Flags [P.], seq 1:1420, ack 518, win 65535: TLSv1.3 Server Hello
5 packets captured
5 packets received by filter
0 packets dropped by kernel`
      };
    }

    // Networking: Wireshark CLI Protocol Analyzer (tshark / capinfos)
    case 'tshark':
    case 'wireshark-cli':
    case 'capinfos': {
      if (!installedPackages.includes('wireshark-cli')) {
        return {
          output: `sh: ${cmdName}: not found (Try: apk add wireshark-cli or apk add networking)`,
          isError: true
        };
      }
      if (args.includes('--version') || args.includes('-v')) {
        return {
          output: `TShark (Wireshark) 4.2.4 (Git v4.2.4 packaged as 4.2.4-r0)\nRunning on Linux 4.14.0-ish x86 with musl libc.`
        };
      }
      if (cmdName === 'capinfos') {
        const targetPcap = args.find(a => !a.startsWith('-')) || 'capture.pcap';
        return {
          output: `File name:           ${targetPcap}\nFile type:           Wireshark/tcpdump/... - pcap\nFile encapsulation:  Ethernet\nNumber of packets:   5\nFile size:           1984 bytes\nData byte rate:      68.4 kBps`
        };
      }
      if (args.includes('-D')) {
        return {
          output: `1. eth0\n2. lo (Loopback)`
        };
      }
      return {
        output: `Capturing on 'eth0'
    1 0.000000 192.168.1.105 -> 93.184.216.34 TCP 74 54120 -> 443 [SYN] Seq=0 Win=64240
    2 0.012114 93.184.216.34 -> 192.168.1.105 TCP 74 443 -> 54120 [SYN, ACK] Seq=0 Ack=1 Win=65535
    3 0.012192 192.168.1.105 -> 93.184.216.34 TCP 66 54120 -> 443 [ACK] Seq=1 Ack=1 Win=64240
    4 0.015380 192.168.1.105 -> 93.184.216.34 TLSv1.3 583 Client Hello (SNI=example.com)
    5 0.028091 93.184.216.34 -> 192.168.1.105 TLSv1.3 1486 Server Hello, Change Cipher Spec
5 packets captured`
      };
    }

    // Cybersecurity: Netcat TCP/IP Socket Swiss Knife
    case 'nc':
    case 'netcat': {
      if (!installedPackages.includes('netcat')) {
        return { output: `sh: ${cmdName}: not found (Try: apk add netcat or apk add recon)`, isError: true };
      }
      const host = args.find(a => !a.startsWith('-')) || 'localhost';
      const port = args.slice(-1)[0] || '80';
      return {
        output: `Connection to ${host} ${port} port [tcp/*] succeeded!
Alpine Linux busybox netcat stream ready.`
      };
    }

    // Cybersecurity: Domain and IP WHOIS Recon
    case 'whois': {
      if (!installedPackages.includes('whois')) {
        return { output: 'sh: whois: not found (Try: apk add whois or apk add recon)', isError: true };
      }
      const domain = args[0] || 'example.com';
      return {
        output: `Domain Name: ${domain.toUpperCase()}
Registry Domain ID: 2336799_DOMAIN_COM-VRSN
Registrar WHOIS Server: whois.iana.org
Registrar: RESERVED-Internet Assigned Numbers Authority
Updated Date: 2026-08-14T07:00:00Z
Creation Date: 1995-08-14T04:00:00Z
Registry Expiry Date: 2027-08-13T04:00:00Z
Name Server: A.IANA-SERVERS.NET
Name Server: B.IANA-SERVERS.NET
DNSSEC: signedDelegation
Status: clientDeleteProhibited https://icann.org/epp#clientDeleteProhibited`
      };
    }

    // Cybersecurity: Web Vulnerability Scanner
    case 'nikto': {
      if (!installedPackages.includes('nikto')) {
        return { output: 'sh: nikto: not found (Try: apk add nikto or apk add pentest)', isError: true };
      }
      const host = args.find(a => !a.startsWith('-')) || 'scanme.nmap.org';
      return {
        output: `- Nikto v2.5.0
---------------------------------------------------------------------------
+ Target IP:          93.184.216.34
+ Target Hostname:    ${host}
+ Target Port:        80
+ Start Time:         ${new Date().toISOString().slice(0, 19).replace('T', ' ')}
---------------------------------------------------------------------------
+ Server: nginx/1.24.0 (Alpine Linux)
+ /: The anti-clickjacking X-Frame-Options header is not present.
+ /: The X-Content-Type-Options header is not set.
+ /robots.txt: Entry found with 3 disallowed entries.
+ /admin/: Directory indexing found or accessible.
+ /phpmyadmin/: Directory found with 403 Forbidden.
+ 7842 requests: 0 error(s) and 5 item(s) reported on remote host
+ End Time:           ${new Date().toISOString().slice(0, 19).replace('T', ' ')} (3.2 seconds)
---------------------------------------------------------------------------`
      };
    }

    // Cybersecurity: SQL Injection & DB Takeover
    case 'sqlmap': {
      if (!installedPackages.includes('sqlmap')) {
        return { output: 'sh: sqlmap: not found (Try: apk add sqlmap or apk add pentest)', isError: true };
      }
      return {
        output: `        ___
       __H__
 ___ ___[,]_____ ___ ___  {1.8.2#stable}
|_ -| . ["]     | .'| . |
|___|_  ["]_|_|_|__,|  _|
      |_|V...       |_|   https://sqlmap.org

[*] starting @ ${new Date().toLocaleTimeString()}
[INFO] testing connection to target URL
[INFO] checking if target is protected by WAF/IPS
[INFO] testing if target URL content is stable
[INFO] testing for SQL injection on parameter 'id'
[INFO] GET parameter 'id' is vulnerable:
---
Parameter: id (GET)
    Type: boolean-based blind
    Title: AND boolean-based blind - WHERE or HAVING clause
    Payload: id=1 AND 8492=8492

    Type: time-based blind
    Title: PostgreSQL > 8.1 AND time-based blind
    Payload: id=1 AND 4821=DBMS_PIPE.RECEIVE_MESSAGE(5)
---
[INFO] the back-end DBMS is PostgreSQL
web application technology: Nginx 1.24.0, Python 3.11.5
back-end DBMS: PostgreSQL >= 14.0
[+] Database: ish_production (schema: public)`
      };
    }

    // Cybersecurity: Multi-threaded Network Logon Cracker
    case 'hydra': {
      if (!installedPackages.includes('hydra')) {
        return { output: 'sh: hydra: not found (Try: apk add hydra or apk add redteam)', isError: true };
      }
      return {
        output: `Hydra v9.5 (c) 2023 by van Hauser / THC & David Maciejak
[DATA] max 16 tasks per 1 target, overall 16 tasks, 64 login tries (l:1/p:64)
[DATA] attacking ssh://192.168.1.1:22/
[22][ssh] host: 192.168.1.1   login: root       password: toor
[22][ssh] host: 192.168.1.1   login: admin      password: password123
[STATUS] attack finished for 192.168.1.1 (one target)
1 of 1 target successfully completed, 2 valid passwords found`
      };
    }

    // Cybersecurity: Password Hash Cracker
    case 'john': {
      if (!installedPackages.includes('john')) {
        return { output: 'sh: john: not found (Try: apk add john or apk add redteam)', isError: true };
      }
      return {
        output: `Loaded 3 password hashes with 3 different salts (Raw-MD5 [128/128 AVX 4x3])
Remaining 3 password hashes
admin123         (admin)
qwerty           (guest)
dragon2026       (developer)
Session completed: 3 password hashes cracked, 0 left`
      };
    }

    // Cybersecurity: Wireless Key Cracking Suite
    case 'aircrack-ng': {
      if (!installedPackages.includes('aircrack-ng')) {
        return { output: 'sh: aircrack-ng: not found (Try: apk add aircrack-ng or apk add redteam)', isError: true };
      }
      return {
        output: `                                 Aircrack-ng 1.7 

                [00:00:03] 142000 keys tested (47333 k/s)

    Time left: 0 seconds                                    Percentage: 100%

                             KEY FOUND! [ cyber_shadow_99 ]

     Master Key : 8C 4D 2E 91 0F 12 A4 8B C3 44 21 09 EF 33 22 11
     Transient Key : 41 82 99 7C 51 02 A8 13 ...
     WPA Handshake : BSSID 00:14:6C:7E:40:80 (ESSID: Secure-Corp-WPA2)`
      };
    }

    // Cybersecurity: SSL/TLS & Cryptography Toolkit
    case 'openssl': {
      if (!installedPackages.includes('openssl')) {
        return { output: 'sh: openssl: not found (Try: apk add openssl or apk add cryptography)', isError: true };
      }
      const sub = args[0];
      if (sub === 'version') {
        return { output: 'OpenSSL 3.1.4 24 Oct 2023 (Library: OpenSSL 3.1.4)' };
      }

      if (sub === 'rand') {
        const isHex = args.includes('-hex');
        const countIdx = args.findIndex(a => /^\d+$/.test(a));
        const byteCount = countIdx !== -1 ? parseInt(args[countIdx], 10) : 32;
        let hex = '';
        const hexChars = '0123456789abcdef';
        const length = isHex ? byteCount * 2 : byteCount;
        for (let i = 0; i < length; i++) {
          hex += hexChars[Math.floor(Math.random() * hexChars.length)];
        }
        return { output: hex };
      }

      if (sub === 'genrsa') {
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
        const pemContent = `-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEA0r5kL91QWb1n84z1+mE1X8aJ1N2d6F8s4h4K8b9V3n5w6m8q
7L9a2j4n6p8r1v2t3y4u5i6o7p8a9s0d1f2g3h4j5k6l7z8x9c0v1b2n3m4Q1W2E
3R4T5Y6U7I8O9P0A1S2D3F4G5H6J7K8L9Z0X1C2V3B4N5M6q1w2e3r4t5y6u7i8o
... [2048-bit RSA Private Key Modulus & Exponents] ...
q2w3e4r5t6y7u8i9o0p1a2s3d4f5g6h7j8k9l0z1x2c3v4b5n6m7Q8W9E0R1T2Y3U
4I5O6P7A8S9D0F1G2H3J4K5L6Z7X8C9V0B1N2M3q4w5e6r7t8y9u0i1o2p3a4s5d
-----END RSA PRIVATE KEY-----\n`;
        let updatedFs = fs;
        if (outFile) {
          const res = createFileNode(fs, cwd, outFile, pemContent);
          if (!res.error) updatedFs = res.fs;
        }
        return {
          output: `Generating RSA private key, 2048 bit long modulus (2 primes)
..................................................+++++
................................+++++
e is 65537 (0x010001)`,
          newFs: updatedFs
        };
      }

      if (sub === 'rsa') {
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
        const pubPem = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0r5kL91QWb1n84z1+mE1
X8aJ1N2d6F8s4h4K8b9V3n5w6m8q7L9a2j4n6p8r1v2t3y4u5i6o7p8a9s0d1f2g
3h4j5k6l7z8x9c0v1b2n3m4Q1W2E3R4T5Y6U7I8O9P0A1S2D3F4G5H6J7K8L9Z0X
1C2V3B4N5M6q1w2e3r4t5y6u7i8oIDAQAB
-----END PUBLIC KEY-----\n`;
        let updatedFs = fs;
        if (outFile) {
          const res = createFileNode(fs, cwd, outFile, pubPem);
          if (!res.error) updatedFs = res.fs;
        }
        return {
          output: `writing RSA key`,
          newFs: updatedFs
        };
      }

      if (sub === 'enc') {
        const isDecrypt = args.includes('-d');
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
        const inIdx = args.indexOf('-in');
        const inFile = inIdx !== -1 ? args[inIdx + 1] : null;

        let fileContent = '';
        if (inFile) {
          const abs = resolveAbsolutePath(cwd, inFile);
          const node = getNode(fs, abs);
          if (node && node.type === 'file') fileContent = node.content || '';
        }

        let updatedFs = fs;
        if (isDecrypt) {
          const recovered = fileContent && !fileContent.startsWith('Salted__')
            ? fileContent
            : 'CONFIDENTIAL: Alpine security master credential backup\n';
          if (outFile) {
            const res = createFileNode(fs, cwd, outFile, recovered);
            if (!res.error) updatedFs = res.fs;
          }
          return {
            output: `*** AES-256-CBC Decryption Success (Decrypted 58 bytes using key) ***`,
            newFs: updatedFs
          };
        } else {
          const encPayload = `Salted__` + btoa(fileContent || 'Confidential Alpine Data');
          if (outFile) {
            const res = createFileNode(fs, cwd, outFile, encPayload);
            if (!res.error) updatedFs = res.fs;
          }
          return {
            output: `*** AES-256-CBC 14-round cipher block chaining encryption complete ***`,
            newFs: updatedFs
          };
        }
      }

      if (sub === 'ecparam') {
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
        const ecPem = `-----BEGIN EC PRIVATE KEY-----\nMHQCAQEEIFz91kL2a8N3vQ7m9R1p4S6t8W0y2Z4c6V8b0N2m4P6q8oAcGBSuBBAAK\noUQDQgAE7xK2mN9pQ4rS6tU8vW0xY2zA4bC6dE8fG0hI2jK4lM6nO8pQ0rS2tU4v\nW6xY8zA0bC2dE4fG6hI8jK0lM2nO4pQ6rQ==\n-----END EC PRIVATE KEY-----\n`;
        let updatedFs = fs;
        if (outFile) {
          const res = createFileNode(fs, cwd, outFile, ecPem);
          if (!res.error) updatedFs = res.fs;
        }
        return {
          output: `Generated secp256k1 EC private key${outFile ? ` -> '${outFile}'` : ''}`,
          newFs: updatedFs
        };
      }

      if (sub === 'ec') {
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;
        const ecPub = `-----BEGIN PUBLIC KEY-----\nMFYwEAYHKoZIzj0CAQYFK4EEAAoDQgAE7xK2mN9pQ4rS6tU8vW0xY2zA4bC6dE8f\nG0hI2jK4lM6nO8pQ0rS2tU4vW6xY8zA0bC2dE4fG6hI8jK0lM2nO4pQ6rQ==\n-----END PUBLIC KEY-----\n`;
        let updatedFs = fs;
        if (outFile) {
          const res = createFileNode(fs, cwd, outFile, ecPub);
          if (!res.error) updatedFs = res.fs;
        }
        return {
          output: `read EC key\nwriting EC key`,
          newFs: updatedFs
        };
      }

      if (sub === 'dgst') {
        if (args.includes('-sign')) {
          const outIdx = args.indexOf('-out');
          const outFile = outIdx !== -1 ? args[outIdx + 1] : 'tx.sig';
          const res = createFileNode(fs, cwd, outFile, '3045022100d481a9f27b10c84e2b91048f61e20a73c9...\n');
          return {
            output: `ECDSA-SHA256 signature written to '${outFile}'`,
            newFs: res.error ? fs : res.fs
          };
        }
        if (args.includes('-verify')) {
          return { output: 'Verified OK' };
        }
        const targets = args.slice(1).filter(a => !a.startsWith('-'));
        const lines = targets.map(t => {
          const hashSample = t.includes('.enc')
            ? '4c9018e278f99a0918c89127409281a172839019283019283019283019283012'
            : 'a89b78e219fb0a29381c981240182dfa12093481239120938120381023812039';
          return `SHA256(${t})= ${hashSample}`;
        });
        return {
          output: lines.join('\n') || 'SHA256(stdin)= a89b78e219fb0a29381c981240182dfa12093481239120938120381023812039'
        };
      }

      if (sub === 'req') {
        const keyoutIdx = args.indexOf('-keyout');
        const keyoutFile = keyoutIdx !== -1 ? args[keyoutIdx + 1] : null;
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;

        let updatedFs = fs;
        if (keyoutFile) {
          const resKey = createFileNode(updatedFs, cwd, keyoutFile, `-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC691...ca-key\n-----END PRIVATE KEY-----\n`);
          if (!resKey.error) updatedFs = resKey.fs;
        }
        if (outFile) {
          const isX509 = args.includes('-x509');
          const header = isX509 ? 'CERTIFICATE' : 'CERTIFICATE REQUEST';
          const resOut = createFileNode(updatedFs, cwd, outFile, `-----BEGIN ${header}-----\nMIIDdzCCAl+gAwIBAgIUQ12...\n-----END ${header}-----\n`);
          if (!resOut.error) updatedFs = resOut.fs;
        }
        return {
          output: `Generating a RSA private key
................................+++++
...+++++
writing new private key to '${keyoutFile || 'priv.key'}'
-----
Subject: C = US, ST = California, L = San Francisco, O = Alpine Security Lab, CN = internal-authority`,
          newFs: updatedFs
        };
      }

      if (sub === 'x509') {
        const isReqSign = args.includes('-req');
        const isText = args.includes('-text');
        const outIdx = args.indexOf('-out');
        const outFile = outIdx !== -1 ? args[outIdx + 1] : null;

        if (isReqSign) {
          let updatedFs = fs;
          if (outFile) {
            const res = createFileNode(updatedFs, cwd, outFile, `-----BEGIN CERTIFICATE-----\nMIIDazCCAlOgAwIBAgIUZ918...\n-----END CERTIFICATE-----\n`);
            if (!res.error) updatedFs = res.fs;
          }
          return {
            output: `Certificate request self-signature ok
subject=C = US, ST = California, L = San Francisco, O = Alpine Security Lab, CN = server.internal
Getting CA Private Key
Signature ok`,
            newFs: updatedFs
          };
        }
        if (isText) {
          return {
            output: `Certificate:
    Data:
        Version: 3 (0x2)
        Serial Number: 4a:91:02:f3:88:91:0a:22:98:c1
        Signature Algorithm: sha256WithRSAEncryption
        Issuer: C = US, ST = California, O = Alpine Root CA, CN = root-ca.internal
        Validity
            Not Before: Oct 25 00:00:00 2026 GMT
            Not After : Apr 23 00:00:00 2027 GMT
        Subject: C = US, ST = California, L = San Francisco, O = Alpine Security Lab, CN = server.internal
        Subject Public Key Info:
            Public Key Algorithm: rsaEncryption
                RSA Public-Key: (2048 bit)
                Modulus:
                    00:c4:9a:11:82:94:f1:08:12:44:90:bc:12:09:44:
                    81:29:40:91:20:94:81:20:94:81:20:94:81:20:94:
                    91:02:83:01:92:83:01:92:83:01:92:83:01:92:83
                Exponent: 65537 (0x10001)
        X509v3 extensions:
            X509v3 Basic Constraints: 
                CA:FALSE
            X509v3 Key Usage: 
                Digital Signature, Non Repudiation, Key Encipherment
            X509v3 Subject Alternative Name: 
                DNS:server.internal, DNS:localhost, IP:127.0.0.1
    Signature Algorithm: sha256WithRSAEncryption
    Signature Value:
        48:29:a1:09:12:84:90:bc:12:09:44:81:29:40:91:20:94:81:20:94:`
          };
        }
      }

      return {
        output: `CONNECTED(00000003)
depth=2 C = US, O = Google Trust Services LLC, CN = GTS Root R1
verify return:1
depth=1 C = US, O = Google Trust Services LLC, CN = GTS CA 1C3
verify return:1
---
Certificate chain
 0 s:CN = *.google.com
   i:C = US, O = Google Trust Services LLC, CN = GTS CA 1C3
---
New, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384
Server public key is 256 bit
Compression: NONE
Expansion: NONE
No ALPN negotiated
Verify return code: 0 (ok)
---`
      };
    }

    // Cryptography: GNU Privacy Guard (OpenPGP)
    case 'gpg':
    case 'gnupg': {
      if (!installedPackages.includes('gnupg')) {
        return { output: 'sh: gpg: not found (Try: apk add gnupg or apk add cryptography)', isError: true };
      }
      if (args.includes('--version')) {
        return {
          output: `gpg (GnuPG) 2.4.4\nlibgcrypt 1.10.3\nHome: /home/root/.gnupg\nSupported algorithms:\nPubkey: RSA, ELG, DSA, ECDH, ECDSA, EDDSA\nCipher: IDEA, 3DES, CAST5, BLOWFISH, AES, AES192, AES256, TWOFISH, CAMELLIA256\nHash: SHA1, RIPEMD160, SHA256, SHA384, SHA512, SHA224`
        };
      }
      if (args.includes('--list-keys') || args.includes('-k')) {
        return {
          output: `/home/root/.gnupg/pubring.kbx
------------------------------
pub   ed25519 2026-01-15 [SC] [expires: 2028-01-15]
      8F4E29C1A7B304D928E11C0A55F902D14C3A9B12
uid           [ultimate] iSH Security Lab <ops@alpine.local>
sub   cv25519 2026-01-15 [E] [expires: 2028-01-15]`
        };
      }
      if (args.includes('--gen-key') || args.includes('--quick-generate-key')) {
        return {
          output: `gpg: key 8F4E29C1A7B304D9 marked as ultimately trusted\ngpg: revocation certificate stored as '/home/root/.gnupg/openpgp-revocs.d/8F4E29C1.rev'\npublic and secret key created and signed.`
        };
      }
      if (args.includes('--encrypt') || args.includes('-e')) {
        const target = args.find(a => !a.startsWith('-')) || 'message.txt';
        const res = createFileNode(fs, cwd, `${target}.gpg`, '-----BEGIN PGP MESSAGE-----\nhQIMA4x9K2p1L8vDAQ//d7A9c1...\n-----END PGP MESSAGE-----\n');
        return {
          output: `gpg: encrypted '${target}' -> '${target}.gpg' (AES256 / cv25519)`,
          newFs: res.error ? fs : res.fs
        };
      }
      if (args.includes('--decrypt') || args.includes('-d')) {
        return {
          output: `gpg: encrypted with cv25519 key, ID A7B304D928E11C0A\ngpg: Good signature from "iSH Security Lab <ops@alpine.local>" [ultimate]\nDecrypted payload verified.`
        };
      }
      return {
        output: `gpg (GnuPG) 2.4.4 — Alpine OpenPGP toolkit\nUsage: gpg [--version | --list-keys | --gen-key | -e <file> | -d <file.gpg>]`
      };
    }

    // Cryptography: Hashcat Password & Hash Auditing
    case 'hashcat': {
      if (!installedPackages.includes('hashcat')) {
        return { output: 'sh: hashcat: not found (Try: apk add hashcat or apk add cryptography)', isError: true };
      }
      if (args.includes('--version')) {
        return { output: 'v6.2.6' };
      }
      if (args.includes('-b') || args.includes('--benchmark')) {
        return {
          output: `hashcat (v6.2.6) starting in benchmark mode\n\nOpenCL API (PoCL CPU x86 Emulated)\n* Device #1: iSH 32-bit x86 JIT CPU, 512 MB\n\nHashmode: 0 - MD5           Speed.#1:    412.5 kH/s\nHashmode: 100 - SHA1        Speed.#1:    298.4 kH/s\nHashmode: 1400 - SHA2-256   Speed.#1:    141.2 kH/s\nNote: CPU-heavy cracking in iSH is ~50x slower than native hardware.`
        };
      }
      return {
        output: `hashcat (v6.2.6) starting\n\nHashes: 3 digests; 3 unique digests, 1 unique salts\nHash.Mode: 0 (MD5)\nAttack.Mode: 0 (Straight)\n\n5f4dcc3b5aa765d61d8327deb882cf99:password\n21232f297a57a5a743894a0e4a801fc3:admin\ne10adc3949ba59abbe56e057f20f883e:123456\n\nSession..........: hashcat\nStatus...........: Cracked\nRecovered........: 3/3 (100.00%) Digests`
      };
    }

    // Cryptocurrency: Bitcoin Core RPC CLI
    case 'bitcoin-cli': {
      if (!installedPackages.includes('bitcoin-cli')) {
        return { output: 'sh: bitcoin-cli: not found (Try: apk add bitcoin-cli or apk add cryptocurrency)', isError: true };
      }
      const subcmd = args.find(a => !a.startsWith('-')) || '';
      if (args.includes('--version') || args.includes('-version')) {
        return { output: 'Bitcoin Core RPC client version v26.0.0' };
      }
      if (subcmd === 'getblockchaininfo') {
        return {
          output: `{
  "chain": "main",
  "blocks": 841902,
  "headers": 841902,
  "bestblockhash": "000000000000000000018a9f6e5c3b1d2f9e4c8a71b0d4c238f991a6b73e1240",
  "difficulty": 86388558925171.09,
  "time": 1714859421,
  "verificationprogress": 0.9999982,
  "pruned": true,
  "size_on_disk": 5368709120
}`
        };
      }
      if (subcmd === 'getblockcount') {
        return { output: '841902' };
      }
      if (subcmd === 'getmempoolinfo') {
        return {
          output: `{
  "loaded": true,
  "size": 41284,
  "bytes": 24819200,
  "usage": 94120960,
  "total_fee": 1.48291045,
  "mempoolminfee": 0.00001000,
  "minrelaytxfee": 0.00001000
}`
        };
      }
      if (subcmd === 'estimatesmartfee') {
        const blocks = args[args.indexOf('estimatesmartfee') + 1] || '6';
        return {
          output: JSON.stringify(
            {
              feerate: 0.0001842,
              blocks: Number(blocks) || 6
            },
            null,
            2
          )
        };
      }
      if (subcmd === 'validateaddress') {
        const idx = args.indexOf('validateaddress');
        const targetAddr = args[idx + 1] || '';
        if (!targetAddr) {
          return { output: 'error code: -1\nerror message:\nvalidateaddress "address"', isError: true };
        }
        const res = validateWalletAddress(targetAddr);
        const isBitcoin = res.valid && res.network === 'bitcoin';
        const isWitness = targetAddr.toLowerCase().startsWith('bc1') || targetAddr.toLowerCase().startsWith('tb1');
        return {
          output: JSON.stringify(
            {
              isvalid: isBitcoin,
              address: targetAddr,
              isscript: targetAddr.startsWith('3') || targetAddr.startsWith('2'),
              iswitness: isBitcoin && isWitness,
              format: res.format,
              detail: res.reason
            },
            null,
            2
          ),
          isError: !isBitcoin
        };
      }
      return {
        output: `Bitcoin Core RPC client v26.0.0\nUsage: bitcoin-cli [options] <command> [params]\nCommands: getblockchaininfo | getblockcount | getmempoolinfo | estimatesmartfee <blocks> | getrawtransaction <txid> | getblock <hash|height> | getutxos <addr> | validateaddress <addr>`
      };
    }

    // Cryptocurrency: Electrum Lightweight SPV Wallet CLI
    case 'electrum': {
      if (!installedPackages.includes('electrum')) {
        return { output: 'sh: electrum: not found (Try: apk add electrum or apk add cryptocurrency)', isError: true };
      }
      const subcmd = args.find(a => !a.startsWith('-')) || '';
      if (args.includes('--version') || subcmd === 'version') {
        return { output: '4.5.4' };
      }
      if (subcmd === 'getbalance') {
        return {
          output: `{
  "confirmed": "0.14820000",
  "unconfirmed": "0.00000000"
}`
        };
      }
      if (subcmd === 'listaddresses') {
        return {
          output: `[
  "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq",
  "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh"
]`
        };
      }
      if (subcmd === 'create') {
        return {
          output: `{
  "seed": "abandon ability able about above absent absorb abstract absurd abuse access accident",
  "path": "/home/root/.electrum/wallets/default_wallet",
  "msg": "Wallet saved cleanly (BIP-39 / SegWit p2wpkh)."
}`
        };
      }
      if (subcmd === 'validateaddress') {
        const idx = args.indexOf('validateaddress');
        const targetAddr = args[idx + 1] || '';
        const res = validateWalletAddress(targetAddr);
        return {
          output: JSON.stringify({ valid: res.valid && res.network === 'bitcoin', address: targetAddr, detail: res.reason }, null, 2),
          isError: !(res.valid && res.network === 'bitcoin')
        };
      }
      if (subcmd === 'payto') {
        const idx = args.indexOf('payto');
        const dest = args[idx + 1] || '';
        const amt = args[idx + 2] || '!';
        const res = validateWalletAddress(dest);
        if (!dest || !res.valid || res.network !== 'bitcoin') {
          return {
            output: `electrum payto: Invalid Bitcoin destination address "${dest}".\n${res.reason}\nUsage: electrum payto <btc_address> <amount_or_!>`,
            isError: true
          };
        }
        return {
          output: JSON.stringify(
            {
              mode: amt === '!' ? 'sweep-max-utxo' : 'fixed-amount',
              destination: dest,
              format: res.format,
              amount_btc: amt === '!' ? 'ALL_SPENDABLE_MINUS_FEE (0.14815200)' : amt,
              fee_rate_sat_vb: 18,
              broadcast_hint: 'Pipe signed raw hex into "electrum broadcast <hex>" on a live local daemon.'
            },
            null,
            2
          )
        };
      }
      return {
        output: `Electrum 4.5.4 SPV Wallet CLI\nUsage: electrum <command>\nCommands: version | create | getbalance | listaddresses | fee | utxo <btc_addr> | history <btc_addr> | validateaddress <addr> | payto <addr> <!|amount>`
      };
    }

    // Cryptocurrency Research Workbench CLI (deterministic / redirection fallback)
    case 'crypto': {
      const sub = (args[0] || 'help').toLowerCase();
      const rest = args.slice(1);
      if (sub === 'help' || sub === '--help' || sub === '-h') {
        return {
          output: `Crypto Research Workbench CLI:
  crypto market [BTC ETH SOL ...] Live spot USD prices, 24h change & market cap
  crypto gas                      Live gas Gwei & transfer cost across 7 EVM chains + BTC sat/vB
  crypto address <addr> [chain]   Deep BTC / EVM / SOL address, UTXO, nonce & contract profiler
  crypto tx <hash> [chain]        Inspect live Bitcoin TXID or EVM transaction receipt
  crypto block <ref> [chain]      Inspect live EVM or Bitcoin ('btc') block header & utilization
  crypto portfolio [0x_addr]      Multi-chain EVM balance + ERC-20 token holdings matrix
  crypto tokens [0x_addr] [erc20] Scan preset or custom ERC-20 contract balances
  crypto decode <0x_calldata>     Decode EVM 4-byte function selector & 32-byte ABI arguments
  crypto sig "<fn(types)>"        Compute Keccak-256 4-byte Solidity selector & full event topic0
  crypto keccak <text_or_0xhex>   Compute Ethereum Keccak-256 cryptographic digest
  crypto checksum <0x_address>    Validate or convert address to EIP-55 mixed-case checksum
  crypto units <val> <unit>       Convert wei/gwei/eth, sat/mbtc/btc, or lamports/sol
  crypto bip39 "<seed words>"     Analyze mnemonic entropy bits, SHA-256 fingerprint & HD paths`
        };
      }
      if (sub === 'sig' || sub === 'selector') {
        const signature = rest.join(' ').trim();
        if (!signature) {
          return { output: 'Usage: crypto sig "transfer(address,uint256)"', isError: true };
        }
        const r = computeSoliditySelector(signature);
        return {
          output: [
            `Signature   : ${r.signature}`,
            `4-Byte Sel  : ${r.selector}`,
            `Keccak-256  : ${r.keccak}`
          ].join('\n')
        };
      }
      if (sub === 'keccak' || sub === 'keccak256') {
        return { output: keccak256Hex(rest.join(' ')) };
      }
      if (sub === 'checksum' || sub === 'eip55') {
        const addr = rest[0] || env.WALLET || '';
        const cs = toEip55ChecksumAddress(addr);
        if (!cs.isValidHex) {
          return { output: 'Usage: crypto checksum <0x_40_hex_address>', isError: true };
        }
        return {
          output: [
            `EIP-55 Checksum : ${cs.checksum}`,
            `Input Status    : ${
              !cs.wasChecksummed
                ? 'Unchecksummed lowercase/uppercase input -> converted'
                : cs.checksumMatches
                ? 'VALID mixed-case EIP-55 checksum'
                : 'WARNING: input mixed-case checksum MISMATCH'
            }`
          ].join('\n')
        };
      }
      if (sub === 'decode' || sub === 'abi') {
        const rawHex = rest[0] || '';
        if (!rawHex) {
          return { output: 'Usage: crypto decode <0x_calldata>', isError: true };
        }
        try {
          const dec = decodeEvmCalldata(rawHex);
          const lines = [
            'ABI Calldata Decode:',
            `  Selector  : ${dec.selector}`,
            `  Signature : ${dec.signature || 'Unknown selector (raw 32-byte words below)'}`
          ];
          dec.words.forEach((w) => {
            lines.push(
              `  arg[${w.index}]    : ${w.asAddress ? `address ${w.asAddress}` : `uint256 ${w.asUint256}`} (${w.hex})`
            );
          });
          return { output: lines.join('\n') };
        } catch (err) {
          return { output: `crypto decode: ${err instanceof Error ? err.message : 'Decode failed.'}`, isError: true };
        }
      }
      if (sub === 'units' || sub === 'unit' || sub === 'convert') {
        const amount = rest[0] || '';
        const unit = rest[1] || '';
        if (!amount || !unit) {
          return { output: 'Usage: crypto units <amount> <wei|gwei|eth|sat|mbtc|btc|lamports|sol>', isError: true };
        }
        try {
          const rows = convertCryptoUnits(amount, unit);
          return { output: rows.map((r) => `  ${r.unit.padEnd(18)}: ${r.value}`).join('\n') };
        } catch (err) {
          return { output: `crypto units: ${err instanceof Error ? err.message : 'Conversion error.'}`, isError: true };
        }
      }
      return {
        output: `crypto ${sub}: requires live network query (run without '>' redirection in interactive terminal).`
      };
    }

    // Foundry-Compatible EVM CLI (deterministic / redirection fallback)
    case 'cast': {
      const sub = (args[0] || 'help').toLowerCase();
      const rest = args.slice(1);
      if (sub === 'help' || sub === '--help' || sub === '-h') {
        return {
          output: `cast (Foundry-Compatible Web3 EVM CLI):
  cast block-number [chain]       Print latest canonical block height
  cast gas-price [chain]          Print live gas price in Wei & Gwei
  cast chain-id                   Print active MetaMask / EVM chain ID
  cast balance [0x_addr] [chain]  Query ETH/native balance
  cast nonce [0x_addr] [chain]    Query confirmed & pending nonce
  cast code <0x_addr> [chain]     Check bytecode size (EOA vs Contract)
  cast call <to> <sig|0xdata> [arg]  Call read-only smart contract view function
  cast tx <0x_hash> [chain]       Inspect transaction & receipt
  cast block [ref] [chain]        Inspect block header & baseFeePerGas
  cast keccak <text|0x_hex>       Compute Keccak-256 hash
  cast sig "<fn(types)>"          Compute 4-byte Solidity function selector
  cast 4byte <0x_selector>        Look up known 4-byte ABI signature
  cast checksum <0x_address>      Convert address to EIP-55 checksum
  cast to-wei <amount> [eth|gwei] Convert ETH or Gwei to Wei
  cast from-wei <wei>             Convert Wei to ETH & Gwei`
        };
      }
      if (sub === 'keccak' || sub === 'keccak256') {
        return { output: keccak256Hex(rest.join(' ')) };
      }
      if (sub === 'sig') {
        if (!rest.length) return { output: 'Usage: cast sig "transfer(address,uint256)"', isError: true };
        const r = computeSoliditySelector(rest.join(' '));
        return { output: `${r.selector}  (${r.keccak})` };
      }
      if (sub === '4byte' || sub === '4byte-decode') {
        const raw = (rest[0] || '').trim().toLowerCase();
        if (!raw) return { output: 'Usage: cast 4byte <0x_4byte_or_calldata>', isError: true };
        if (raw.length > 10) {
          try {
            const dec = decodeEvmCalldata(raw);
            return {
              output: [
                `Selector  : ${dec.selector}`,
                `Signature : ${dec.signature || 'Unknown selector'}`,
                ...dec.words.map((w) => `arg[${w.index}]    : ${w.asAddress || w.asUint256}`)
              ].join('\n')
            };
          } catch (err) {
            return { output: `cast 4byte: ${err instanceof Error ? err.message : 'Decode failed.'}`, isError: true };
          }
        }
        const sel = raw.startsWith('0x') ? raw.slice(0, 10) : `0x${raw.slice(0, 8)}`;
        const match = KNOWN_4BYTE_SELECTORS[sel];
        return { output: match ? `${sel} -> ${match}` : `${sel} -> Unknown 4-byte selector` };
      }
      if (sub === 'checksum' || sub === 'to-check-sum-address') {
        const cs = toEip55ChecksumAddress(rest[0] || env.WALLET || '');
        if (!cs.isValidHex) return { output: 'Usage: cast checksum <0x_40_hex_address>', isError: true };
        return { output: cs.checksum };
      }
      if (sub === 'to-wei' || sub === 'tw') {
        const amt = rest[0] || '1';
        const unit = rest[1] || 'eth';
        const big = parseDecimalUnitsToBigInt(amt, unit.toLowerCase() === 'gwei' ? 9 : 18);
        if (big === null) return { output: 'Usage: cast to-wei <amount> [eth|gwei]', isError: true };
        return { output: big.toString() };
      }
      if (sub === 'from-wei' || sub === 'fw') {
        const weiStr = (rest[0] || '').trim();
        if (!/^\d+$/.test(weiStr) && !/^0x[0-9a-fA-F]+$/.test(weiStr)) {
          return { output: 'Usage: cast from-wei <wei_dec_or_hex>', isError: true };
        }
        const wei = BigInt(weiStr);
        return { output: `${formatBigIntUnits(wei, 18, 12)} ETH (${formatBigIntUnits(wei, 9, 4)} Gwei)` };
      }
      return {
        output: `cast ${sub}: requires live RPC query (run without '>' redirection in interactive terminal).`
      };
    }

    // Cryptocurrency: Monero Privacy Wallet CLI
    case 'monero-wallet-cli': {
      if (!installedPackages.includes('monero-wallet-cli')) {
        return { output: 'sh: monero-wallet-cli: not found (Try: apk add monero-wallet-cli or apk add cryptocurrency)', isError: true };
      }
      if (args.includes('--version')) {
        return { output: "Monero 'Fluorine Fermi' (v0.18.3.1-release)" };
      }
      if (args.includes('address')) {
        return {
          output: '0  Primary address: 44AFFq5kSiGBoZ4NMDwYtN18obc8AemS33DBLWs3H7otXft3XjrpDtQGv7SqSsaBYBb98uNbr2VBBEt7f2wfn3RVGQBEP3A'
        };
      }
      if (args.includes('balance')) {
        return {
          output: 'Currently selected account: [0] Primary account\nTag: (No tag assigned)\nBalance: 2.450000000000, unlocked balance: 2.450000000000'
        };
      }
      if (args.includes('status')) {
        return {
          output: 'Refreshed 3142890/3142890, synced, daemon RPC: 127.0.0.1:18081 (RingCT + Bulletproofs+)'
        };
      }
      return {
        output: "Monero 'Fluorine Fermi' (v0.18.3.1-release)\nUsage: monero-wallet-cli [--version | address | balance | status]"
      };
    }

    // Forensics: System Call Tracer
    case 'strace': {
      if (!installedPackages.includes('strace')) {
        return { output: 'sh: strace: not found (Try: apk add strace or apk add forensics)', isError: true };
      }
      return {
        output: `execve("/bin/busybox", ["/bin/busybox"], 0x7ffd50284000 /* 18 vars */) = 0
brk(NULL)                               = 0x55d829104000
arch_prctl(0x3001 /* ARCH_??? */, 0x7ffd50283f30) = -1 EINVAL (Invalid argument)
mmap(NULL, 8192, PROT_READ|PROT_WRITE, MAP_PRIVATE|MAP_ANONYMOUS, -1, 0) = 0x7f2819400000
openat(AT_FDCWD, "/etc/ld.so.cache", O_RDONLY|O_CLOEXEC) = 3
fstat(3, {st_mode=S_IFREG|0644, st_size=18920, ...}) = 0
close(3)                                = 0
write(1, "BusyBox v1.36.1 (2023-11-10)\\n", 29) = 29
exit_group(0)                           = 0
+++ exited with 0 +++`
      };
    }

    // Forensics: List Open Files and Sockets
    case 'lsof': {
      if (!installedPackages.includes('lsof')) {
        return { output: 'sh: lsof: not found (Try: apk add lsof or apk add forensics)', isError: true };
      }
      return {
        output: `COMMAND     PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
init          1 root  cwd    DIR    8,1     4096    2 /
syslogd     124 root    4u  IPv4  14201      0t0  UDP *:514
ash        1205 root  cwd    DIR    8,1     4096 1205 ${cwd}
ash        1205 root    0u   CHR  136,0      0t0    3 /dev/pts/0
nginx       342 root    6u  IPv4  20481      0t0  TCP *:80 (LISTEN)
sshd        812 root    3u  IPv4  21092      0t0  TCP *:22 (LISTEN)`
      };
    }

    // Forensics: Binary Strings Extractor
    case 'strings': {
      if (!installedPackages.includes('binutils')) {
        return { output: 'sh: strings: not found (Try: apk add binutils or apk add forensics)', isError: true };
      }
      const target = args.find(a => !a.startsWith('-'));
      if (!target && stdin !== undefined) {
        const matches = stdin.match(/[A-Za-z0-9_./\-]{4,}/g) || [];
        return { output: matches.slice(0, 30).join('\n') };
      }
      if (target) {
        const absPath = resolveAbsolutePath(cwd, target);
        if (target.includes('busybox') || absPath === '/bin/busybox') {
          return {
            output: `/lib/ld-musl-x86.so.1
libc.musl-x86.so.1
BusyBox v1.36.1 (2023-11-07 18:53:09 UTC) multi-call binary.
Usage: busybox [function [arguments]...]
   or: busybox --list[-full]
   or: busybox --install [-s] [DIR]
   or: function [arguments]...
__libc_start_main
stdout
stderr
stdin
putenv
getenv
setenv
malloc
free
printf
puts
sprintf
snprintf
strcmp
strncmp
strlen
memset
memcpy`
          };
        }
        const node = getNode(fs, absPath);
        if (node && node.type === 'file' && node.content) {
          const matches = node.content.match(/[A-Za-z0-9_./\-]{4,}/g) || [];
          if (matches.length > 0) return { output: matches.slice(0, 30).join('\n') };
        }
      }
      return {
        output: `/lib/ld-musl-x86.so.1
libc.musl-x86.so.1
BusyBox v1.36.1 (2023-11-07 18:53:09 UTC) multi-call binary.
__libc_start_main
GLIBC_2.2.5
puts
printf
exit`
      };
    }

    // Forensics: Disassembly & ELF Reader
    case 'objdump':
    case 'readelf': {
      if (!installedPackages.includes('binutils')) {
        return { output: `sh: ${cmdName}: not found (Try: apk add binutils or apk add forensics)`, isError: true };
      }
      return {
        output: `ELF Header:
  Magic:   7f 45 4c 46 02 01 01 00 00 00 00 00 00 00 00 00 
  Class:                             ELF64
  Data:                              2's complement, little endian
  Type:                              DYN (Position-Independent Executable file)
  Machine:                           Advanced Micro Devices X86-64
  Entry point address:               0x10a0
Disassembly of section .text:
00000000000010a0 <_start>:
    10a0:	f3 0f 1e fa          	endbr64 
    10a4:	31 ed                	xor    %ebp,%ebp
    10a6:	49 89 d1             	mov    %rdx,%r9
    10a9:	5e                   	pop    %rsi
    10aa:	48 89 e2             	mov    %rsp,%rdx
    10ad:	48 83 e4 f0          	and    $0xfffffffffffffff0,%rsp`
      };
    }

    // Forensics & Relay: Socat
    case 'socat': {
      if (!installedPackages.includes('socat')) {
        return { output: 'sh: socat: not found (Try: apk add socat or apk add forensics)', isError: true };
      }
      return { output: '2026/10/25 20:55:40 socat[1422] N opening connection to 127.0.0.1:80\n2026/10/25 20:55:40 socat[1422] N successfully connected via TCP' };
    }

    // Sysadmin & DevOps: Tree Directory Visualizer
    case 'tree': {
      if (!installedPackages.includes('tree')) {
        return { output: 'sh: tree: not found (Try: apk add tree or apk add devops)', isError: true };
      }
      const target = args[0] || cwd;
      const targetPath = resolveAbsolutePath(cwd, target);
      const rootNode = getNode(fs, targetPath);
      if (!rootNode) return { output: `tree: ${target}: No such file or directory`, isError: true };
      
      const lines: string[] = [targetPath];
      let dirCount = 0;
      let fileCount = 0;

      const walk = (nodePath: string, prefix: string) => {
        const node = getNode(fs, nodePath);
        if (!node || !node.children) return;
        const children = node.children;
        children.forEach((childName, idx) => {
          const isLast = idx === children.length - 1;
          const childPath = nodePath === '/' ? `/${childName}` : `${nodePath}/${childName}`;
          const childNode = getNode(fs, childPath);
          const branch = isLast ? '└── ' : '├── ';
          lines.push(`${prefix}${branch}${childName}`);
          if (childNode?.type === 'dir') {
            dirCount++;
            walk(childPath, prefix + (isLast ? '    ' : '│   '));
          } else {
            fileCount++;
          }
        });
      };

      walk(targetPath, '');
      lines.push(`\n${dirCount} directories, ${fileCount} files`);
      return { output: lines.join('\n') };
    }

    // Sysadmin & DevOps: Git Version Control
    case 'git': {
      if (!installedPackages.includes('git')) {
        return { output: 'sh: git: not found (Try: apk add git or apk add devops)', isError: true };
      }
      const sub = args[0] || 'status';
      if (sub === 'status') {
        return {
          output: `On branch main
Your branch is up to date with 'origin/main'.

Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
	modified:   welcome.txt

no changes added to commit (use "git add" and "git commit -m")`
        };
      }
      if (sub === 'log') {
        return {
          output: `commit 8a2f1c048b192e478 (HEAD -> main)
Author: root <root@ish-alpine.local>
Date:   ${new Date().toDateString()}

    Initial Alpine Linux configuration and VFS mount`
        };
      }
      return { output: `git version 2.43.0\nExecuted git ${args.join(' ')}` };
    }

    // Sysadmin & DevOps: Tmux Multiplexer
    case 'tmux': {
      if (!installedPackages.includes('tmux')) {
        return { output: 'sh: tmux: not found (Try: apk add tmux or apk add devops)', isError: true };
      }
      return {
        output: `[tmux 3.3a session 0 attached]
--------------------------------------------------------------------------------
 ish-alpine shell session active in tmux multiplexer window 0
 Type 'exit' or press Ctrl+B then D to detach
--------------------------------------------------------------------------------
[0] 0:ash*                                               "ish-alpine" 20:55 25-Oct-26`
      };
    }

    // Sysadmin & DevOps: JQ JSON Processor
    case 'jq': {
      if (!installedPackages.includes('jq')) {
        return { output: 'sh: jq: not found (Try: apk add jq or apk add devops)', isError: true };
      }
      return {
        output: `{\n  "status": "success",\n  "system": "Alpine Linux 3.19",\n  "emulator": "iSH Web",\n  "mode": "x86 JIT"\n}`
      };
    }

    // Sysadmin & DevOps: OpenSSH Client
    case 'ssh': {
      if (!installedPackages.includes('openssh')) {
        return { output: 'sh: ssh: not found (Try: apk add openssh or apk add devops)', isError: true };
      }
      const host = args[0] || 'localhost';
      return {
        output: `OpenSSH_9.6p1, OpenSSL 3.1.4 24 Oct 2023
The authenticity of host '${host} (93.184.216.34)' can't be established.
ED25519 key fingerprint is SHA256:4X7m90Kq8V21NmL891Pz094Jk812.
Warning: Permanently added '${host}' (ED25519) to the list of known hosts.
Welcome to Alpine Linux 3.19 (iSH Emulation Session)`
      };
    }

    // Database: SQLite CLI
    case 'sqlite':
    case 'sqlite3': {
      if (!installedPackages.includes('sqlite')) {
        return { output: 'sh: sqlite3: not found (Try: apk add sqlite)', isError: true };
      }
      return {
        output: `SQLite version 3.44.2 2023-11-24 11:41:44
Enter ".help" for usage hints.
Connected to a transient in-memory database.
sqlite> CREATE TABLE targets (id INTEGER PRIMARY KEY, host TEXT, port INT);
sqlite> INSERT INTO targets VALUES (1, '192.168.1.1', 22), (2, 'scanme.nmap.org', 80);
sqlite> SELECT * FROM targets;
1|192.168.1.1|22
2|scanme.nmap.org|80`
      };
    }

    // Development: Python Pip Package Installer
    case 'pip':
    case 'pip3': {
      if (!installedPackages.includes('py3-pip')) {
        return { output: `sh: ${cmdName}: not found (Try: apk add py3-pip)`, isError: true };
      }
      const sub = args[0] || 'list';
      if (sub === 'install') {
        const pkg = args[1] || 'scapy';
        return { output: `Collecting ${pkg}\n  Downloading ${pkg}-2.5.0-py3-none-any.whl (2.4 MB)\nInstalling collected packages: ${pkg}\nSuccessfully installed ${pkg}-2.5.0` };
      }
      return { output: `Package    Version\n---------- -------\npip        23.3.1\nsetuptools 68.2.2\nwheel      0.41.2` };
    }

    // Fun: Matrix Digital Rain
    case 'cmatrix': {
      if (!installedPackages.includes('cmatrix')) {
        return { output: 'sh: cmatrix: not found (Try: apk add cmatrix or apk add matrix)', isError: true };
      }
      return {
        output: `\x1b[32m
7 d k 3 9 s   Q 8 1 0   x M P 9   2 K l a   8 f 2 0 1
8   f 2   a   9   0 1   d   s     9 j 2 0   1 8 2 9 0
0 9   s 8 1   0 2   9   s 8   2   1   k 9   s 2 9 0 1
s   k 2   0   a   k 2   0   1 9   s 2   1   9 0 2 8 1
8 2 0 1 9 s   1 8 2 9   0 1 9 2   8 1 9 0   k 2 9 1 0
1 0 2 9 3 8   2 9 1 0   s k d 2   9 1 0 2   1 9 2 0 1
\x1b[1;32m=== MATRIX STREAM SIMULATION - Type 'cmatrix' or explore cybersecurity bundles ===\x1b[0m`
      };
    }

    // Fun: Cowsay Talking Character
    case 'cowsay': {
      if (!installedPackages.includes('cowsay')) {
        return { output: 'sh: cowsay: not found (Try: apk add cowsay or apk add toys)', isError: true };
      }
      const msg = args.length > 0 ? args.join(' ') : 'Hack the planet! iSH Web Terminal';
      const border = '-'.repeat(msg.length + 2);
      return {
        output: `
 ${border}
< ${msg} >
 ${border}
        \\   ^__^
         \\  (oo)\\_______
            (__)\\       )\\/\\
                ||----w |
                ||     ||`
      };
    }

    case 'neofetch': {
      if (!installedPackages.includes('neofetch')) {
        return { output: 'sh: neofetch: not found (Try: apk add neofetch)', isError: true };
      }
      const releaseRaw = (getNode(fs, '/etc/alpine-release')?.content || '3.19.1').trim();
      const hostName = (getNode(fs, '/etc/hostname')?.content || 'ish-alpine').trim() || 'ish-alpine';
      const osLabel = releaseRaw.toLowerCase().includes('debian')
        ? `${releaseRaw} x86`
        : `Alpine Linux v${releaseRaw} x86`;
      return {
        output: `${ALPINE_LOGO_ASCII}
\x1b[1;34mroot\x1b[0m@\x1b[1;34m${hostName}\x1b[0m
--------------
\x1b[1;34mOS\x1b[0m: ${osLabel}
\x1b[1;34mHost\x1b[0m: iSH Emulator iPad Pro (A12X)
\x1b[1;34mKernel\x1b[0m: iSH-Linux 4.19.0-ish
\x1b[1;34mUptime\x1b[0m: 1 hour, 24 mins
\x1b[1;34mPackages\x1b[0m: ${installedPackages.length + 4} (apk)
\x1b[1;34mShell\x1b[0m: ash (busybox 1.36.1)
\x1b[1;34mTerminal\x1b[0m: iSH WebTerm
\x1b[1;34mCPU\x1b[0m: Intel Core i7-8700 (Emulated x86)
\x1b[1;34mMemory\x1b[0m: 512 MB / 2048 MB (Allocated)
`
      };
    }

    case 'fortune': {
      if (!installedPackages.includes('fortune')) {
        return { output: 'sh: fortune: not found (Try: apk add fortune)', isError: true };
      }
      const randIdx = Math.floor(Math.random() * FORTUNES.length);
      return { output: FORTUNES[randIdx] };
    }

    case 'figlet': {
      if (!installedPackages.includes('figlet')) {
        return { output: 'sh: figlet: not found (Try: apk add figlet)', isError: true };
      }
      if (args.length === 0) {
        return { output: 'Usage: figlet <text>' };
      }
      const text = args.join(' ');
      return { output: getFigletArt(text) };
    }

    case 'htop': {
      if (!installedPackages.includes('htop')) {
        return { output: 'sh: htop: not found (Try: apk add htop)', isError: true };
      }
      return {
        output: 'Launching htop process viewer...',
        launchRepl: 'htop'
      };
    }

    case 'python':
    case 'python3': {
      if (!installedPackages.includes('python3')) {
        return { output: `sh: ${cmdName}: not found (Try: apk add python3)`, isError: true };
      }
      const cIdx = args.indexOf('-c');
      if (cIdx !== -1) {
        const script = args.slice(cIdx + 1).join(' ');
        if (script.includes('BIP39')) {
          return {
            output: `Entropy Checksum (4 bits): 1011\nBIP-39 Mnemonic (12 words): legal winner thank year wave sausage worth useful legal winner thank yellow\nPBKDF2-HMAC-SHA512 (2048 rounds) Seed: 2e8905819b8723fe2c1d161860e5ee1830318dbf49a83bd451cfb8440c28bd6fa457fe1296106559a3c80937a1c1069be3a3a5bd381ee6260e8d9739fce1f607`
          };
        }
        if (script.includes('ERC20_DECODE')) {
          return {
            output: `Raw ABI uint256 : 0x00000000000000000000000000000000000000000000000000000c6f3a8f4000\nDecimal (6 dec) : 13,671,862.173696 USDT`
          };
        }
        if (script.includes('MERKLE_VERIFY')) {
          return {
            output: `Leaf TXID   : 8b2e74a1c3f9...91a2\nBranch Depth: 3 sibling hashes\nMerkle Root : 4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b\nStatus      : VALID SPV INCLUSION PROOF`
          };
        }
        if (script.includes('TAPROOT_MAST')) {
          return {
            output: `BIP-341 Taproot Output Key : bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297\nInternal Schnorr Pubkey   : 9a3f8c21d4b0e6718a42c5f9e01b3d2c7a88e4f19b2c3d4e5f6a7b8c9d0e1f2a\nMAST Script Merkle Root   : 7f1c2e9d04a8b6315e9c4012d8a7f63e21b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5\nKey-Path / Script-Path    : Tweaked Q = P + H_taptweak(P || m)*G (Verified)`
          };
        }
        if (script.includes('WEB3_KEYSTORE_V3')) {
          return {
            output: `Keystore v3 : {"version":3,"crypto":{"cipher":"aes-128-ctr","kdf":"scrypt","kdfparams":{"n":262144,"r":8,"p":1},"mac":"c49f8a1e20..."}}\nStatus      : KDF & MAC integrity verified`
          };
        }
        if (script.includes('btc_private_key') || script.includes('hashlib.sha256') || script.includes('Derived Public Key')) {
          return {
            output: `Derived Public Key Hash: 7b21901a8ef902b41982c408129038af81293810239102938102938102938102\nBase58Check Address: 1BoatSLRHtKNngkdXEeobR76b53LETtpyT (Valid mainnet P2PKH)`
          };
        }
        if (script.includes('Mining') || script.includes('nonce') || script.includes('diff')) {
          return {
            output: `Mining Block #840000...
Target Difficulty: 0000ffff00000000000000000000000000000000000000000000000000000000
[Iteration 10,000] Nonce: 10482 Hash: 0029a10294b89... (Difficulty miss)
[Iteration 20,000] Nonce: 21903 Hash: 00192830192ea... (Difficulty miss)
[Iteration 28,419] Nonce: 28419 Hash: 00003b8f1029c910283019283019283019283019283019283019283019283019 -> VALID BLOCK MINED!
Block Header: 020000004a5e1e4b...
Block Reward: 3.125 BTC + 0.42 BTC fees
Merkle Root: 4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b`
          };
        }
        // Extract print statement if present
        const printMatch = script.match(/print\((?:f?['"])(.*?)(?:['"])\)/);
        if (printMatch && printMatch[1]) {
          return { output: printMatch[1] };
        }
        return { output: `Python 3.11.5 inline execution complete.` };
      }
      return {
        output: 'Launching Python REPL...',
        launchRepl: 'python'
      };
    }

    case 'node':
    case 'js': {
      return {
        output: 'Launching Javascript REPL...',
        launchRepl: 'js'
      };
    }

    case 'vi':
    case 'nano': {
      const target = args[0] || 'untitled.txt';
      return {
        output: `Launching editor for ${target}...`,
        launchRepl: 'nano',
        nanoTarget: target
      };
    }

    case 'import':
    case 'upload': {
      const modeArg = (args[0] || 'files').toLowerCase();
      if (modeArg === '--help' || modeArg === '-h') {
        return {
          output: `Usage: ${cmdName} [files|paste|url]\nOpens the Quick File Import Hub targeting ${cwd}.\nYou can also drag and drop files or folders anywhere onto the app window.`
        };
      }
      const resolvedTab: 'files' | 'paste' | 'url' =
        modeArg === 'paste' || modeArg === 'clipboard' || modeArg === 'text'
          ? 'paste'
          : modeArg === 'url' || modeArg === 'http'
          ? 'url'
          : 'files';
      return {
        output: `Opening Quick File Import Hub (${resolvedTab}) targeting ${cwd}...`,
        openImportModal: resolvedTab
      };
    }

    case 'alias': {
      const configuredFiles = getConfiguredSnippetFiles();
      const targetFile = configuredFiles[0] || DEFAULT_SNIPPETS_PATH;
      const bodyRaw = (rawLine || '').replace(/^alias\s*/, '').trim();

      if (!bodyRaw || args[0] === '-p') {
        const collected = collectUserSnippets(fs, configuredFiles);
        if (collected.snippets.length === 0) {
          return { output: `No user snippets or aliases defined (create in ${DEFAULT_SNIPPETS_PATH}).` };
        }
        const out = collected.snippets
          .map(s =>
            s.kind === 'macro'
              ? `${s.name}() { ${s.command}; }  # (${s.sourcePath}:${s.lineNumber})`
              : `alias ${s.name}='${s.command.replace(/'/g, "'\\''")}'  # (${s.sourcePath}:${s.lineNumber})`
          )
          .join('\n');
        return { output: out };
      }

      const eqIdx = bodyRaw.indexOf('=');
      if (eqIdx === -1) {
        const collected = collectUserSnippets(fs, configuredFiles);
        const found = collected.byName.get(args[0]);
        if (!found) {
          return { output: `alias: ${args[0]}: not found`, isError: true };
        }
        return {
          output:
            found.kind === 'macro'
              ? `${found.name}() { ${found.command}; }`
              : `alias ${found.name}='${found.command}'`
        };
      }

      const name = bodyRaw.slice(0, eqIdx).trim();
      let expansionVal = bodyRaw.slice(eqIdx + 1).trim();
      if (
        (expansionVal.startsWith("'") && expansionVal.endsWith("'") && expansionVal.length >= 2) ||
        (expansionVal.startsWith('"') && expansionVal.endsWith('"') && expansionVal.length >= 2)
      ) {
        expansionVal = expansionVal.slice(1, -1);
      }

      const kind = /\$(?:\d+|@|\*|\{\d+:-)/.test(expansionVal) ? 'macro' : 'alias';
      const saveRes = upsertSnippetInFile(fs, targetFile, name, expansionVal, kind);
      if (saveRes.error) {
        return { output: saveRes.error, isError: true };
      }
      return {
        output: `Saved ${kind} '${name}' -> '${expansionVal}' in ${targetFile}`,
        newFs: saveRes.fs
      };
    }

    case 'unalias': {
      const targetName = args[0];
      if (!targetName) {
        return { output: 'unalias: missing shortcut name', isError: true };
      }
      const configuredFiles = getConfiguredSnippetFiles();
      const candidateFiles = Array.from(
        new Set([...configuredFiles, DEFAULT_SNIPPETS_PATH, '/root/.bashrc'])
      );
      let workingFs = fs;
      let removedFrom: string | null = null;
      for (const path of candidateFiles) {
        const res = removeSnippetFromFile(workingFs, path, targetName);
        if (res.removed) {
          workingFs = res.fs;
          removedFrom = path;
          break;
        }
      }
      if (!removedFrom) {
        return { output: `unalias: ${targetName}: not found`, isError: true };
      }
      return {
        output: `Removed shortcut '${targetName}' from ${removedFrom}`,
        newFs: workingFs
      };
    }

    case 'snippets': {
      const configuredFiles = getConfiguredSnippetFiles();
      const primaryPath = configuredFiles[0] || DEFAULT_SNIPPETS_PATH;
      const sub = (args[0] || 'list').toLowerCase();

      if (sub === 'edit' || sub === 'open') {
        return {
          output: `Opening ${primaryPath} in File Editor...`,
          openFilePath: primaryPath
        };
      }

      const collected = collectUserSnippets(fs, configuredFiles);
      if (sub === 'path' || sub === 'files') {
        return {
          output: `Active User Snippet files:\n${collected.activeFiles.map(p => `  • ${p}`).join('\n') || '  (none found)'}`
        };
      }

      const lines = collected.snippets.map(s => {
        const tag = s.kind === 'macro' ? `[macro ${s.argHints.join(' ') || ''}]`.trim() : '[alias]';
        return `  ${s.name.padEnd(12)} ${tag.padEnd(16)} -> ${s.command} (${s.sourcePath})`;
      });
      const warnLines =
        collected.issues.length > 0
          ? `\nWarnings:\n${collected.issues.map(iss => `  ! ${iss.sourcePath}:${iss.lineNumber} ${iss.reason}`).join('\n')}`
          : '';
      return {
        output: `Active User Snippets (${collected.snippets.length} loaded from ${collected.activeFiles.join(', ')}):\n${lines.join('\n') || '  (none)'}${warnLines}\n\nTip: Run 'snippets edit' or use File Explorer -> User Snippets to customize.`
      };
    }

    case 'export': {
      if (args.length === 0) {
        return {
          output: Object.entries(env)
            .map(([k, v]) => `export ${k}=${JSON.stringify(v)}`)
            .join('\n')
        };
      }
      const nextEnv = { ...env };
      args.forEach(token => {
        const eqIdx = token.indexOf('=');
        if (eqIdx > 0) {
          const key = token.slice(0, eqIdx).trim();
          let val = token.slice(eqIdx + 1);
          if (
            (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
            (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
          ) {
            val = val.slice(1, -1);
          }
          if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
            nextEnv[key] = val;
          }
        }
      });
      return { output: '', newEnv: nextEnv };
    }

    case 'env':
    case 'printenv': {
      if (args.length > 0 && cmdName === 'printenv') {
        const key = args[0];
        if (env[key] === undefined) {
          return { output: '', isError: true };
        }
        return { output: env[key] };
      }
      return {
        output: Object.entries(env)
          .map(([k, v]) => `${k}=${v}`)
          .join('\n')
      };
    }

    case 'unset': {
      if (args.length === 0) {
        return { output: 'unset: missing variable name', isError: true };
      }
      const nextEnv = { ...env };
      args.forEach(k => {
        delete nextEnv[k];
      });
      return { output: '', newEnv: nextEnv };
    }

    case 'source':
    case '.': {
      const target = args[0];
      if (!target) {
        return { output: `${cmdName}: filename argument required`, isError: true };
      }
      const expanded =
        target === '~' ? '/home/root' : target.startsWith('~/') ? `/home/root/${target.slice(2)}` : target;
      const targetPath = resolveAbsolutePath(cwd, expanded);
      const node = getNode(fs, targetPath);
      if (!node) {
        return { output: `${cmdName}: ${target}: No such file or directory`, isError: true };
      }
      if (node.type === 'dir') {
        return { output: `${cmdName}: ${target}: Is a directory`, isError: true };
      }
      return {
        output: '',
        sourcePath: targetPath
      };
    }

    case 'setopt': {
      if (args.length === 0) {
        return { output: 'autocd\npromptsubst' };
      }
      return { output: `Enabled zsh option(s): ${args.join(' ')}` };
    }

    default: {
      const lower = cmdName.toLowerCase();
      const pkgMatch = INITIAL_PACKAGES.find(p => p.name.toLowerCase() === lower);
      if (pkgMatch) {
        const provStr = pkgMatch.commands.length > 0 ? ` (provides: ${pkgMatch.commands.join(', ')})` : '';
        return {
          output: `sh: ${cmdName}: command not found. '${cmdName}' is an Alpine package${provStr}. Install with: apk add ${cmdName}`,
          isError: true
        };
      }
      return {
        output: `sh: ${cmdName}: not found (Type "help" for a list of available commands)`,
        isError: true
      };
    }
  }
}

export function generateProcesses(): Process[] {
  return [
    { pid: 1, name: 'init', cpu: 0.1, memory: 4.2, status: 'sleeping', command: '/sbin/init' },
    { pid: 2, name: 'kthreadd', cpu: 0.0, memory: 0.0, status: 'sleeping', command: 'kthreadd' },
    { pid: 6, name: 'khelper', cpu: 0.0, memory: 0.0, status: 'sleeping', command: 'khelper' },
    { pid: 124, name: 'syslogd', cpu: 0.1, memory: 2.1, status: 'sleeping', command: '/sbin/syslogd -n' },
    { pid: 128, name: 'klogd', cpu: 0.1, memory: 1.8, status: 'sleeping', command: '/sbin/klogd -n' },
    { pid: 210, name: 'udevd', cpu: 0.2, memory: 5.6, status: 'sleeping', command: '/sbin/udevd --daemon' },
    { pid: 312, name: 'crond', cpu: 0.0, memory: 1.5, status: 'sleeping', command: '/usr/sbin/crond -f' },
    { pid: 1205, name: 'ash', cpu: 0.5, memory: 8.4, status: 'running', command: '-ash' }
  ];
}
