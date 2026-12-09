export type FileType = 'file' | 'dir';

export interface VNode {
  name: string;
  type: FileType;
  content?: string; // only for file
  children?: string[]; // array of names or relative/absolute paths for dir
  parentPath: string | null;
  path: string; // absolute path
  size: number; // in bytes
  createdAt: string;
  modifiedAt: string;
}

export interface VFileSystem {
  [path: string]: VNode;
}

export interface Process {
  pid: number;
  name: string;
  cpu: number; // percentage
  memory: number; // MB
  status: 'running' | 'sleeping' | 'stopped' | 'zombie';
  command: string;
}

export interface SystemMetrics {
  cpuUsage: number;
  ramUsage: number;
  ramTotal: number;
  storageUsage: number;
  storageTotal: number;
  uptime: number; // in seconds
}

export interface Package {
  name: string;
  version: string;
  description: string;
  installed: boolean;
  category: string;
  commands: string[];
  size: string;
}

export interface RootFS {
  id: string;
  name: string;
  version: string;
  active: boolean;
  size: string;
  status: 'installed' | 'not-installed' | 'downloading';
  progress?: number;
}

export interface TerminalTheme {
  id: string;
  name: string;
  bg: string; // CSS bg class
  text: string; // CSS text color class
  accent: string; // CSS accent color class
  border: string; // CSS border class
  font: string; // font family name
  isRetro?: boolean;
}

export interface HistoryItem {
  command: string;
  output: string;
  cwd: string;
  timestamp: string;
  isError?: boolean;
  expandedCommand?: string;
  appliedSnippets?: string[];
}

export interface ApkBundle {
  id: string;
  name: string;
  tagline: string;
  category: 'cybersecurity' | 'development' | 'sysadmin' | 'fun';
  icon: string;
  badge?: string;
  packages: string[];
  description: string;
  sampleCommands: { cmd: string; desc: string }[];
}
