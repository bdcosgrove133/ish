import { VFileSystem, VNode } from '../types';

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
    children: ['sh', 'ash', 'ls', 'cat', 'echo', 'mkdir', 'rm', 'pwd', 'clear', 'apk', 'neofetch', 'htop', 'ping', 'curl', 'uname', 'uptime', 'whoami', 'vi', 'nano', 'help'],
    parentPath: '/',
    path: '/bin',
    size: 0,
    createdAt: new Date().toISOString(),
    modifiedAt: new Date().toISOString()
  },
  '/etc': {
    name: 'etc',
    type: 'dir',
    children: ['alpine-release', 'hostname', 'hosts', 'resolv.conf', 'apk'],
    parentPath: '/',
    path: '/etc',
    size: 0,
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
    children: ['welcome.txt', 'notes.md'],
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
    children: ['messages'],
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
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error('Failed to parse VFS from local storage', e);
  }
  return { ...INITIAL_FS };
}

export function savePersistedFS(fs: VFileSystem) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fs));
  } catch (e) {
    console.error('Failed to save VFS to local storage', e);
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
