import { VFileSystem, VNode } from '../types';

export const DEFAULT_SNIPPETS_CONTENT = `# iSH User Snippets & Command Macros (~/.ish_snippets)
# Define custom bash aliases or command macros below.
# Changes take effect immediately across the Terminal & Autocomplete.
#
# Supported formats:
#   alias <name>='<command>'
#   alias <name>="<command>"
#   <name>() { <command using $1, $2, $@>; }
#   @macro <name> = <command using $1, $2, $@>

# Quick System & Package Shortcuts
alias ll="ls -la"
alias sys="uname -a && uptime && free"
alias dfh="df && mount"
alias apkup="apk update && apk upgrade"
alias ips="cat /etc/hosts && cat /etc/resolv.conf"

# Parameterized Command Macros ($1, $2, \${1:-default}, $@)
mkcd() { mkdir -p $1 && cd $1; }
probe() { nmap -sV $1; }
randhex() { openssl rand -hex \${1:-32}; }
peek() { ls -la $1 && tree $1; }
`;

export const DEFAULT_ZSHRC_CONTENT = `# iSH Zsh Initialization (~/.zshrc)
# Parsed and executed automatically upon terminal session start.
# Edit this file and run \`source ~/.zshrc\` to apply changes live.

export USER="root"
export HOST="ish-alpine"
export HOME="/home/root"
export SHELL="/bin/zsh"
export EDITOR="nano"
export PATH="/usr/local/bin:/usr/bin:/bin"
export PROMPT="%n@%m:%~# "

# Custom zsh options & aliases
setopt autocd
alias cls="clear"
alias la="ls -la"

# Startup greeting
echo "[.zshrc] Initialized $USER@$HOST ($SHELL)"
`;

const INITIAL_FS: VFileSystem = {
  '/': {
    name: '/',
    type: 'dir',
    children: ['bin', 'etc', 'home', 'root', 'tmp', 'usr', 'var'],
    parentPath: null,
    path: '/',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/bin': {
    name: 'bin',
    type: 'dir',
    children: ['sh', 'ash', 'busybox', 'ls', 'cat', 'head', 'tail', 'wc', 'sort', 'uniq', 'grep', 'strings', 'echo', 'mkdir', 'rm', 'pwd', 'clear', 'apk', 'neofetch', 'htop', 'ping', 'curl', 'uname', 'uptime', 'whoami', 'vi', 'nano', 'help'],
    parentPath: '/',
    path: '/bin',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/bin/busybox': {
    name: 'busybox',
    type: 'file',
    content: `BusyBox v1.36.1 (2023-11-07 18:53:09 UTC) multi-call binary.
Usage: busybox [function [arguments]...]
   or: busybox --list[-full]
   or: busybox --install [-s] [DIR]
   or: function [arguments]...

Currently defined functions:
	ash, cat, chmod, chown, cp, cut, date, dd, df, dmesg, echo,
	egrep, env, fgrep, find, free, grep, gzip, head, hostname,
	id, kill, killall, ln, ls, md5sum, mkdir, mknod, mktemp,
	more, mount, mv, netstat, nslookup, pidof, ping, ps, pwd,
	rm, rmdir, sed, sh, sha256sum, sleep, sort, strings, sync,
	tail, tar, tee, test, time, top, touch, tr, true, uname,
	uniq, uptime, vi, watch, wc, wget, which, whoami, xargs, zcat
`,
    parentPath: '/bin',
    path: '/bin/busybox',
    size: 894520,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc': {
    name: 'etc',
    type: 'dir',
    children: ['alpine-release', 'os-release', 'hostname', 'hosts', 'resolv.conf', 'apk'],
    parentPath: '/',
    path: '/etc',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/os-release': {
    name: 'os-release',
    type: 'file',
    content: `NAME="Alpine Linux"
ID=alpine
VERSION_ID=3.19.1
PRETTY_NAME="Alpine Linux v3.19.1"
HOME_URL="https://alpinelinux.org/"
BUG_REPORT_URL="https://gitlab.alpinelinux.org/alpine/aports/-/issues"
`,
    parentPath: '/etc',
    path: '/etc/os-release',
    size: 172,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/alpine-release': {
    name: 'alpine-release',
    type: 'file',
    content: '3.19.1\n',
    parentPath: '/etc',
    path: '/etc/alpine-release',
    size: 7,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/hostname': {
    name: 'hostname',
    type: 'file',
    content: 'ish-alpine\n',
    parentPath: '/etc',
    path: '/etc/hostname',
    size: 11,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/hosts': {
    name: 'hosts',
    type: 'file',
    content: '127.0.0.1\tlocalhost\n::1\t\tlocalhost ip6-localhost ip6-loopback\n',
    parentPath: '/etc',
    path: '/etc/hosts',
    size: 53,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/resolv.conf': {
    name: 'resolv.conf',
    type: 'file',
    content: 'nameserver 8.8.8.8\nnameserver 1.1.1.1\n',
    parentPath: '/etc',
    path: '/etc/resolv.conf',
    size: 38,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/apk': {
    name: 'apk',
    type: 'dir',
    children: ['repositories'],
    parentPath: '/etc',
    path: '/etc/apk',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc/apk/repositories': {
    name: 'repositories',
    type: 'file',
    content: 'http://dl-cdn.alpinelinux.org/alpine/v3.19/main\nhttp://dl-cdn.alpinelinux.org/alpine/v3.19/community\n',
    parentPath: '/etc/apk',
    path: '/etc/apk/repositories',
    size: 98,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/home': {
    name: 'home',
    type: 'dir',
    children: ['root'],
    parentPath: '/',
    path: '/home',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/home/root': {
    name: 'root',
    type: 'dir',
    children: ['welcome.txt', 'notes.md', '.ish_snippets', '.zshrc'],
    parentPath: '/home',
    path: '/home/root',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/home/root/welcome.txt': {
    name: 'welcome.txt',
    type: 'file',
    content: '======================================================\n  Welcome to iSH Web Terminal (Alpine Linux Emulator)\n======================================================\n\nThis app replicates the terminal, virtual shell, and Alpine package manager of iSH on iOS.\n\nTry running some of these commands:\n  - apk update              Update the packages index\n  - apk add neofetch        Install the handy system-info tool\n  - neofetch                Show cool ASCII logo and stats\n  - apk add python3         Install Python3 interpreter\n  - python3                 Launch Python interactive shell!\n  - apk add htop            Install htop visual monitor\n  - htop                    Show live running CPU, Memory and processes!\n  - help                    List all available standard commands\n\nYou can also click files in the sidebar explorer to open them directly in the text editor!\n',
    parentPath: '/home/root',
    path: '/home/root/welcome.txt',
    size: 730,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/home/root/notes.md': {
    name: 'notes.md',
    type: 'file',
    content: '# iSH Alpine Notes\n\n- [x] Boot virtual Alpine container\n- [x] Configure virtual package manager\n- [ ] Install nodejs and test npm\n- [ ] Configure custom retro command styles\n',
    parentPath: '/home/root',
    path: '/home/root/notes.md',
    size: 154,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/home/root/.ish_snippets': {
    name: '.ish_snippets',
    type: 'file',
    content: DEFAULT_SNIPPETS_CONTENT,
    parentPath: '/home/root',
    path: '/home/root/.ish_snippets',
    size: DEFAULT_SNIPPETS_CONTENT.length,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/home/root/.zshrc': {
    name: '.zshrc',
    type: 'file',
    content: DEFAULT_ZSHRC_CONTENT,
    parentPath: '/home/root',
    path: '/home/root/.zshrc',
    size: DEFAULT_ZSHRC_CONTENT.length,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/root': {
    name: 'root',
    type: 'dir',
    children: ['.bashrc'],
    parentPath: '/',
    path: '/root',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/root/.bashrc': {
    name: '.bashrc',
    type: 'file',
    content: 'alias ll="ls -la"\nalias neofetch="apk add -q neofetch && neofetch"\nPS1="\\h:\\w\\$ "\n',
    parentPath: '/root',
    path: '/root/.bashrc',
    size: 78,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/tmp': {
    name: 'tmp',
    type: 'dir',
    children: [],
    parentPath: '/',
    path: '/tmp',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/usr': {
    name: 'usr',
    type: 'dir',
    children: ['bin', 'local', 'share'],
    parentPath: '/',
    path: '/usr',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/usr/bin': {
    name: 'bin',
    type: 'dir',
    children: [],
    parentPath: '/usr',
    path: '/usr/bin',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/usr/local': {
    name: 'local',
    type: 'dir',
    children: ['bin'],
    parentPath: '/usr',
    path: '/usr/local',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/usr/local/bin': {
    name: 'bin',
    type: 'dir',
    children: [],
    parentPath: '/usr/local',
    path: '/usr/local/bin',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/usr/share': {
    name: 'share',
    type: 'dir',
    children: [],
    parentPath: '/usr',
    path: '/usr/share',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/var': {
    name: 'var',
    type: 'dir',
    children: ['log', 'cache'],
    parentPath: '/',
    path: '/var',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/var/log': {
    name: 'log',
    type: 'dir',
    children: ['messages', 'ish-session.log'],
    parentPath: '/var',
    path: '/var/log',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/var/log/messages': {
    name: 'messages',
    type: 'file',
    content: 'Jul  4 22:52:51 alpine daemon.info init: booting system...\nJul  4 22:52:52 alpine daemon.info init: mounting rootfs...\nJul  4 22:52:52 alpine daemon.info syslogd: started.\n',
    parentPath: '/var/log',
    path: '/var/log/messages',
    size: 153,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/var/log/ish-session.log': {
    name: 'ish-session.log',
    type: 'file',
    content: 'iSH Web Terminal — Session Command & Result Log\nWaiting for commands...\n',
    parentPath: '/var/log',
    path: '/var/log/ish-session.log',
    size: 72,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/var/cache': {
    name: 'cache',
    type: 'dir',
    children: ['apk'],
    parentPath: '/var',
    path: '/var/cache',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/var/cache/apk': {
    name: 'apk',
    type: 'dir',
    children: [],
    parentPath: '/var/cache',
    path: '/var/cache/apk',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  }
};

const STORAGE_KEY = 'ish_web_vfs';

export function getPersistedFS(): VFileSystem {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!parsed['/etc/alpine-release']) {
          parsed['/etc/alpine-release'] = INITIAL_FS['/etc/alpine-release'];
        }
        if (!parsed['/etc/os-release']) {
          parsed['/etc/os-release'] = INITIAL_FS['/etc/os-release'];
        }
        if (!parsed['/bin/busybox']) {
          parsed['/bin/busybox'] = INITIAL_FS['/bin/busybox'];
        }
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to parse VFS from local storage', e);
  }
  return { ...INITIAL_FS };
}

export function savePersistedFS(fs: VFileSystem): { ok: boolean; error?: string } {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fs));
    }
    return { ok: true };
  } catch (e) {
    console.error('Failed to save VFS to local storage', e);
    return {
      ok: false,
      error: 'Browser storage quota exceeded (~5 MB limit). Remove unused files or clear logs.'
    };
  }
}

export function estimateVfsStorageBytes(fs: VFileSystem): number {
  try {
    return JSON.stringify(fs).length;
  } catch {
    return Object.values(fs).reduce((acc, node) => acc + (node.size || 0), 0);
  }
}

export function clearPersistedFS() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.error('Failed to clear VFS', e);
  }
}

export function getCleanInitialFS(): VFileSystem {
  return { ...INITIAL_FS };
}

export function resolveAbsolutePath(cwd: string, relPath: string): string {
  let cleaned = relPath.trim();
  if (cleaned.startsWith('/')) {
    // absolute path already
  } else {
    // relative path
    if (cwd === '/') {
      cleaned = '/' + cleaned;
    } else {
      cleaned = cwd + '/' + cleaned;
    }
  }

  const parts = cleaned.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }

  const result = '/' + stack.join('/');
  return result;
}

export function getNode(fs: VFileSystem, path: string): VNode | null {
  return fs[path] || null;
}

export function writeNode(fs: VFileSystem, path: string, node: VNode): VFileSystem {
  const newFs = { ...fs, [path]: node };
  // Update parent children if not already present
  if (node.parentPath && newFs[node.parentPath]) {
    const parent = newFs[node.parentPath];
    if (parent.children && !parent.children.includes(node.name)) {
      newFs[node.parentPath] = {
        ...parent,
        children: [...parent.children, node.name],
        modifiedAt: new Date().toISOString()
      };
    }
  }
  savePersistedFS(newFs);
  return newFs;
}

export function writeNodeInMemory(fs: VFileSystem, path: string, node: VNode): VFileSystem {
  const newFs = { ...fs, [path]: node };
  if (node.parentPath && newFs[node.parentPath]) {
    const parent = newFs[node.parentPath];
    if (parent.children && !parent.children.includes(node.name)) {
      newFs[node.parentPath] = {
        ...parent,
        children: [...parent.children, node.name],
        modifiedAt: new Date().toISOString()
      };
    }
  }
  return newFs;
}

export function ensureDirRecursive(
  fs: VFileSystem,
  targetAbsDir: string,
  persist = true
): { fs: VFileSystem; error?: string } {
  const cleanDir = resolveAbsolutePath('/', targetAbsDir);
  if (cleanDir === '/') {
    return fs['/'] ? { fs } : { fs, error: 'Root filesystem missing' };
  }

  const segments = cleanDir.split('/').filter(Boolean);
  let currentFs = { ...fs };
  let currPath = '';
  const now = new Date().toISOString();

  for (const seg of segments) {
    const parentPath = currPath || '/';
    currPath = `${currPath}/${seg}`;
    const existing = currentFs[currPath];

    if (existing) {
      if (existing.type !== 'dir') {
        return { fs, error: `mkdir: cannot create directory '${currPath}': Not a directory` };
      }
    } else {
      const dirNode: VNode = {
        name: seg,
        type: 'dir',
        children: [],
        parentPath,
        path: currPath,
        size: 0,
        createdAt: now,
        modifiedAt: now
      };
      currentFs = writeNodeInMemory(currentFs, currPath, dirNode);
    }
  }

  if (persist) {
    const saved = savePersistedFS(currentFs);
    if (!saved.ok) {
      return { fs, error: saved.error };
    }
  }

  return { fs: currentFs };
}

export type ImportConflictPolicy = 'overwrite' | 'rename' | 'skip';

export function importFileIntoFs(
  fs: VFileSystem,
  destDir: string,
  relativeFilePath: string,
  content: string,
  conflictPolicy: ImportConflictPolicy = 'overwrite',
  persist = true
): {
  fs: VFileSystem;
  path?: string;
  name?: string;
  action: 'created' | 'overwritten' | 'renamed' | 'skipped' | 'error';
  error?: string;
} {
  const cleanRel = relativeFilePath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!cleanRel) {
    return { fs, action: 'error', error: 'Invalid filename' };
  }

  const cleanDest = resolveAbsolutePath('/', destDir || '/home/root');
  const fullRequestedPath = resolveAbsolutePath(cleanDest, cleanRel);
  const parts = fullRequestedPath.split('/').filter(Boolean);
  if (parts.length === 0) {
    return { fs, action: 'error', error: 'Cannot import into root node directly' };
  }

  const originalName = parts[parts.length - 1];
  const parentPath = parts.length > 1 ? '/' + parts.slice(0, -1).join('/') : '/';

  const dirRes = ensureDirRecursive(fs, parentPath, false);
  if (dirRes.error) {
    return { fs, action: 'error', error: dirRes.error };
  }

  const workingFs = dirRes.fs;
  let targetPath = fullRequestedPath;
  let finalName = originalName;
  let action: 'created' | 'overwritten' | 'renamed' = 'created';

  const existing = workingFs[targetPath];
  if (existing) {
    if (existing.type === 'dir') {
      return { fs, action: 'error', error: `'${targetPath}' is an existing directory` };
    }
    if (conflictPolicy === 'skip') {
      return { fs, path: targetPath, name: finalName, action: 'skipped' };
    }
    if (conflictPolicy === 'rename') {
      const dotIdx = originalName.lastIndexOf('.');
      const base = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
      const ext = dotIdx > 0 ? originalName.slice(dotIdx) : '';
      let counter = 1;
      while (workingFs[parentPath === '/' ? `/${base}_${counter}${ext}` : `${parentPath}/${base}_${counter}${ext}`]) {
        counter++;
      }
      finalName = `${base}_${counter}${ext}`;
      targetPath = parentPath === '/' ? `/${finalName}` : `${parentPath}/${finalName}`;
      action = 'renamed';
    } else {
      action = 'overwritten';
    }
  }

  const now = new Date().toISOString();
  const nextNode: VNode = {
    name: finalName,
    type: 'file',
    content,
    parentPath,
    path: targetPath,
    size: content.length,
    createdAt: existing && action === 'overwritten' ? existing.createdAt : now,
    modifiedAt: now
  };

  const nextFs = writeNodeInMemory(workingFs, targetPath, nextNode);
  if (persist) {
    const saved = savePersistedFS(nextFs);
    if (!saved.ok) {
      return { fs, action: 'error', error: saved.error };
    }
  }

  return { fs: nextFs, path: targetPath, name: finalName, action };
}

export function createDirNode(fs: VFileSystem, cwd: string, dirName: string): { fs: VFileSystem; error?: string } {
  const targetPath = resolveAbsolutePath(cwd, dirName);
  
  if (fs[targetPath]) {
    return { fs, error: `mkdir: cannot create directory '${dirName}': File exists` };
  }

  const parts = targetPath.split('/');
  const name = parts[parts.length - 1];
  
  // Find parent path
  const parentParts = parts.slice(0, -1);
  const parentPath = parentParts.join('/') || '/';

  if (!fs[parentPath]) {
    return { fs, error: `mkdir: cannot create directory '${dirName}': No such file or directory` };
  }
  if (fs[parentPath].type !== 'dir') {
    return { fs, error: `mkdir: cannot create directory '${dirName}': Not a directory` };
  }

  const newNode: VNode = {
    name,
    type: 'dir',
    children: [],
    parentPath,
    path: targetPath,
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  };

  const updatedFs = writeNode(fs, targetPath, newNode);
  return { fs: updatedFs };
}

export function createFileNode(fs: VFileSystem, cwd: string, fileName: string, content = ''): { fs: VFileSystem; error?: string } {
  const targetPath = resolveAbsolutePath(cwd, fileName);
  const parts = targetPath.split('/');
  const name = parts[parts.length - 1];
  
  const parentParts = parts.slice(0, -1);
  const parentPath = parentParts.join('/') || '/';

  if (!fs[parentPath]) {
    return { fs, error: `touch: cannot create '${fileName}': No such file or directory` };
  }
  if (fs[parentPath].type !== 'dir') {
    return { fs, error: `touch: cannot create '${fileName}': Not a directory` };
  }

  const existingNode = fs[targetPath];
  if (existingNode) {
    if (existingNode.type === 'dir') {
      return { fs, error: `touch: '${fileName}' is a directory` };
    }
    // Update modified timestamp and overwrite if requested (or just update timestamp for touch)
    const updatedNode = {
      ...existingNode,
      content,
      size: content.length,
      modifiedAt: new Date().toISOString()
    };
    const updatedFs = writeNode(fs, targetPath, updatedNode);
    return { fs: updatedFs };
  }

  const newNode: VNode = {
    name,
    type: 'file',
    content,
    parentPath,
    path: targetPath,
    size: content.length,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  };

  const updatedFs = writeNode(fs, targetPath, newNode);
  return { fs: updatedFs };
}

export function deleteNode(fs: VFileSystem, cwd: string, nodeName: string, recursive = false): { fs: VFileSystem; error?: string } {
  const targetPath = resolveAbsolutePath(cwd, nodeName);
  const node = fs[targetPath];
  
  if (!node) {
    return { fs, error: `rm: cannot remove '${nodeName}': No such file or directory` };
  }

  if (node.type === 'dir' && !recursive) {
    return { fs, error: `rm: cannot remove '${nodeName}': Is a directory` };
  }

  const newFs = { ...fs };

  // Helper to recursively delete children
  function removeRecursive(pathToRemove: string) {
    const item = newFs[pathToRemove];
    if (item && item.type === 'dir' && item.children) {
      for (const childName of item.children) {
        const childPath = pathToRemove === '/' ? `/${childName}` : `${pathToRemove}/${childName}`;
        removeRecursive(childPath);
      }
    }
    delete newFs[pathToRemove];
  }

  // Handle parent children removal
  const parentPath = node.parentPath;
  if (parentPath && newFs[parentPath]) {
    const parent = newFs[parentPath];
    if (parent.children) {
      newFs[parentPath] = {
        ...parent,
        children: parent.children.filter(c => c !== node.name),
        modifiedAt: new Date().toISOString()
      };
    }
  }

  removeRecursive(targetPath);
  savePersistedFS(newFs);
  return { fs: newFs };
}
