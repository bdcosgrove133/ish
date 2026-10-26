import { Package, VFileSystem, Process } from '../types';
import { resolveAbsolutePath, getNode, createFileNode, createDirNode, deleteNode } from './fs';
import { BUNDLE_ALIASES } from './bundles';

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
    description: 'OpenSSH remote terminal login client',
    installed: false,
    category: 'sysadmin',
    commands: ['ssh'],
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

export interface CommandResult {
  output: string;
  isError?: boolean;
  newCwd?: string;
  newFs?: VFileSystem;
  isClear?: boolean;
  launchRepl?: 'python' | 'js' | 'nano' | 'htop' | null;
  nanoTarget?: string;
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

// Split command line by operators (&& or |) while respecting quoted strings
function splitByOperator(cmd: string, op: '&&' | '|'): string[] {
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
    } else {
      current += char;
    }
  }
  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

export function parseAndExecuteCommand(
  cmdStr: string,
  cwd: string,
  fs: VFileSystem,
  installedPackages: string[]
): CommandResult {
  const trimmed = cmdStr.trim();
  if (!trimmed) {
    return { output: '' };
  }

  // 1. Handle command chaining: `cmd1 && cmd2`
  const andParts = splitByOperator(trimmed, '&&');
  if (andParts.length > 1) {
    let accumulatedOutput = '';
    let currentFs = fs;
    let currentCwd = cwd;

    for (const part of andParts) {
      const res = parseAndExecuteCommand(part, currentCwd, currentFs, installedPackages);
      if (res.output) {
        accumulatedOutput += (accumulatedOutput ? '\n' : '') + res.output;
      }
      if (res.newFs) currentFs = res.newFs;
      if (res.newCwd) currentCwd = res.newCwd;
      if (res.isError) {
        return { output: accumulatedOutput, isError: true, newFs: currentFs, newCwd: currentCwd };
      }
      if (res.launchRepl) {
        return { ...res, output: accumulatedOutput, newFs: currentFs, newCwd: currentCwd };
      }
    }
    return { output: accumulatedOutput, newFs: currentFs, newCwd: currentCwd };
  }

  // 2. Handle pipes: `cmd1 | cmd2`
  const pipeParts = splitByOperator(trimmed, '|');
  if (pipeParts.length > 1) {
    const leftCmd = pipeParts[0];
    const rightCmd = pipeParts[1];
    const leftRes = parseAndExecuteCommand(leftCmd, cwd, fs, installedPackages);
    if (leftRes.isError) {
      return leftRes;
    }

    const rightTokens = tokenizeCommandLine(rightCmd);
    const rightTool = rightTokens[0];

    if (rightTool === 'jq') {
      if (!installedPackages.includes('jq')) {
        return { output: 'sh: jq: not found (Try: apk add jq or apk add devops)', isError: true };
      }
      try {
        const parsed = JSON.parse(leftRes.output.trim());
        return {
          output: JSON.stringify(parsed, null, 2),
          newFs: leftRes.newFs,
          newCwd: leftRes.newCwd
        };
      } catch {
        return {
          output: leftRes.output,
          newFs: leftRes.newFs,
          newCwd: leftRes.newCwd
        };
      }
    } else if (rightTool === 'grep') {
      const term = rightTokens[1] || '';
      const lines = leftRes.output.split('\n').filter(l => l.toLowerCase().includes(term.toLowerCase()));
      return { output: lines.join('\n'), newFs: leftRes.newFs, newCwd: leftRes.newCwd };
    } else if (rightTool === 'strings') {
      const lines = (leftRes.output.match(/[A-Za-z0-9_./\-]{4,}/g) || []).slice(0, 30);
      return { output: lines.join('\n'), newFs: leftRes.newFs, newCwd: leftRes.newCwd };
    }
    return leftRes;
  }

  // 3. Handle Redirection: e.g. "echo hello > file.txt" or "echo hello >> file.txt"
  let redirectFile: string | null = null;
  let isAppend = false;
  let actualCmdStr = trimmed;

  // Check if redirection operator is present
  if (trimmed.includes('>>')) {
    const idx = trimmed.indexOf('>>');
    actualCmdStr = trimmed.substring(0, idx).trim();
    redirectFile = trimmed.substring(idx + 2).trim();
    isAppend = true;
  } else if (trimmed.includes('>')) {
    const idx = trimmed.indexOf('>');
    actualCmdStr = trimmed.substring(0, idx).trim();
    redirectFile = trimmed.substring(idx + 1).trim();
    isAppend = false;
  }

  // Parse arguments with quotes preserved
  const args = tokenizeCommandLine(actualCmdStr);
  const commandName = args[0];

  // If redirecting, intercept standard output and write into VFS
  if (redirectFile) {
    const runRes = executeBasicCommand(commandName, args.slice(1), cwd, fs, installedPackages);
    if (runRes.isError) {
      return runRes;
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
      return { output: writeRes.error, isError: true };
    }

    return {
      output: '',
      newFs: writeRes.fs
    };
  }

  return executeBasicCommand(commandName, args.slice(1), cwd, fs, installedPackages);
}

function executeBasicCommand(
  cmdName: string,
  args: string[],
  cwd: string,
  fs: VFileSystem,
  installedPackages: string[]
): CommandResult {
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
  - uname [-a]   Print system information
  - uptime       Display system uptime
  - whoami       Print active user name (root)
  - clear        Clear the terminal screen
  - ping <host>  Simulate continuous ping to host
  - curl <url>   Simulate fetching content from a URL
  
Alpine Package Manager:
  - apk update              Update list of available packages
  - apk add <package-name>  Install virtual packages (e.g., neofetch, htop, python3, fortune, figlet)
  - apk del <package-name>  Uninstall packages
  - apk info                List installed packages
  
Installed Utilities:
  - neofetch  Display logo and system specs (requires apk installation)
  - htop      Launch interactive processes viewer (requires apk installation)
  - python3   Launch Python REPL shell (requires apk installation)
  - fortune   Print an adage (requires apk installation)
  - figlet    Display large ASCII text (requires apk installation)
`
      };

    case 'clear':
      return { output: '', isClear: true };

    case 'pwd':
      return { output: cwd };

    case 'cd': {
      const target = args[0] || '/root';
      const targetPath = resolveAbsolutePath(cwd, target);
      const node = getNode(fs, targetPath);
      if (!node) {
        return { output: `cd: can't cd to ${target}: No such file or directory`, isError: true };
      }
      if (node.type !== 'dir') {
        return { output: `cd: can't cd to ${target}: Not a directory`, isError: true };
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
      return executeBasicCommand('ls', ['-la'], cwd, fs, installedPackages);

    case 'cat': {
      if (args.length === 0) {
        return { output: 'cat: missing filename', isError: true };
      }
      const target = args[0];
      const targetPath = resolveAbsolutePath(cwd, target);
      const node = getNode(fs, targetPath);
      if (!node) {
        return { output: `cat: ${target}: No such file or directory`, isError: true };
      }
      if (node.type === 'dir') {
        return { output: `cat: ${target}: Is a directory`, isError: true };
      }
      return { output: node.content || '' };
    }

    case 'touch': {
      if (args.length === 0) {
        return { output: 'touch: missing filename', isError: true };
      }
      const target = args[0];
      const res = createFileNode(fs, cwd, target, '');
      if (res.error) {
        return { output: res.error, isError: true };
      }
      return { output: '', newFs: res.fs };
    }

    case 'mkdir': {
      if (args.length === 0) {
        return { output: 'mkdir: missing directory name', isError: true };
      }
      const target = args[0];
      const res = createDirNode(fs, cwd, target);
      if (res.error) {
        return { output: res.error, isError: true };
      }
      return { output: '', newFs: res.fs };
    }

    case 'rm': {
      if (args.length === 0) {
        return { output: 'rm: missing operand', isError: true };
      }
      const isRecursive = args.includes('-rf') || args.includes('-r') || args.includes('-f') || args.includes('-rf');
      const filteredArgs = args.filter(a => !a.startsWith('-'));
      if (filteredArgs.length === 0) {
        return { output: 'rm: missing operand', isError: true };
      }
      const target = filteredArgs[0];
      const res = deleteNode(fs, cwd, target, isRecursive);
      if (res.error) {
        return { output: res.error, isError: true };
      }
      return { output: '', newFs: res.fs };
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
        return { output: 'Linux alpine-ish 4.19.0-ish-x86_64 #1 SMP PREEMPT Wed May 20 12:20:01 UTC 2026 i686 GNU/Linux' };
      }
      return { output: 'Linux' };
    }

    case 'whoami':
      return { output: 'root' };

    case 'uptime': {
      return { output: ' 22:52:52 up 1:24,  1 user,  load average: 0.05, 0.03, 0.01' };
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

      if (rawCmd.includes('blockchain.info')) {
        return {
          output: `{\n  "hash": "000000000000000000021a89c910283019283019283019283019283019283019",\n  "time": 1729891200,\n  "block_index": 840120,\n  "height": 840120,\n  "txIndexes": [892019, 892020, 892021],\n  "mrkl_root": "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"\n}`
        };
      }

      if (rawCmd.includes('cloudflare-eth.com') || rawCmd.includes('eth_blockNumber') || rawCmd.includes('eth_gasPrice')) {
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
      const action = args[0];
      if (action === 'update') {
        return {
          output: `fetch http://dl-cdn.alpinelinux.org/alpine/v3.19/main/x86/APKINDEX.tar.gz
fetch http://dl-cdn.alpinelinux.org/alpine/v3.19/community/x86/APKINDEX.tar.gz
v3.19.1-103-g26d6a80436 [http://dl-cdn.alpinelinux.org/alpine/v3.19/main]
v3.19.1-98-g2c19e51921 [http://dl-cdn.alpinelinux.org/alpine/v3.19/community]
OK: 20436 distinct packages available`
        };
      } else if (action === 'add') {
        if (args.length < 2) {
          return { output: 'apk add: missing package name', isError: true };
        }
        const rawPkgNames = args.slice(1).filter(p => !p.startsWith('-'));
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

        return {
          output: `${notesStr}${progressLines}\nExecuting busybox-1.36.1-r4.trigger\nOK: ${pkgsToAdd} installed successfully.`,
          newFs: fs
        };
      } else if (action === 'del') {
        if (args.length < 2) {
          return { output: 'apk del: missing package name', isError: true };
        }
        const pkgName = args[1];
        return {
          output: `(1/1) Purging ${pkgName}...\nOK: ${pkgName} uninstalled.`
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
      const target = args.find(a => !a.startsWith('-')) || 'scanme.nmap.org';
      return {
        output: `Starting Nmap 7.94 ( https://nmap.org ) at ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC
Nmap scan report for ${target} (93.184.216.34)
Host is up (0.012s latency).
rDNS record for 93.184.216.34: ${target}
Not shown: 996 closed tcp ports (reset)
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

      if (sub === 'dgst') {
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
      const target = args[0];
      if (target) {
        const absPath = resolveAbsolutePath(cwd, target);
        const node = getNode(fs, absPath);
        if (node && node.type === 'file' && node.content) {
          const matches = node.content.match(/[A-Za-z0-9_./\-]{4,}/g) || [];
          if (matches.length > 0) return { output: matches.slice(0, 25).join('\n') };
        }
      }
      return {
        output: `/lib/ld-musl-x86_64.so.1
libc.musl-x86_64.so.1
__libc_start_main
GLIBC_2.2.5
puts
printf
exit
AWAVAUATUSH`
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
      return {
        output: `${ALPINE_LOGO_ASCII}
\x1b[1;34mroot\x1b[0m@\x1b[1;34mish-alpine\x1b[0m
--------------
\x1b[1;34mOS\x1b[0m: Alpine Linux v3.19 x86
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

    default:
      return {
        output: `sh: ${cmdName}: not found (Type "help" for a list of available commands)`,
        isError: true
      };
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
