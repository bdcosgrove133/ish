export interface SystemProcessEntry {
  pid: number;
  user: string;
  cpu: number;
  mem: number;
  vsz: number;
  rss: number;
  tty: string;
  stat: string;
  start: string;
  time: string;
  command: string;
  isProtected?: boolean;
}

export interface ParsedPsRow {
  user: string;
  pid: number;
  cpu: string;
  mem: string;
  vsz: string;
  rss: string;
  tty: string;
  stat: string;
  start: string;
  time: string;
  command: string;
}

const DEFAULT_SYSTEM_PROCESSES: SystemProcessEntry[] = [
  {
    pid: 1,
    user: 'root',
    cpu: 0.1,
    mem: 0.8,
    vsz: 2180,
    rss: 1420,
    tty: '?',
    stat: 'Ss',
    start: '21:28',
    time: '0:01',
    command: '/sbin/init',
    isProtected: true
  },
  {
    pid: 124,
    user: 'root',
    cpu: 0.1,
    mem: 0.4,
    vsz: 1640,
    rss: 980,
    tty: '?',
    stat: 'Ss',
    start: '21:28',
    time: '0:00',
    command: '/sbin/syslogd -n'
  },
  {
    pid: 210,
    user: 'root',
    cpu: 0.2,
    mem: 1.1,
    vsz: 3120,
    rss: 1890,
    tty: '?',
    stat: 'Ss',
    start: '21:28',
    time: '0:01',
    command: '/sbin/udevd --daemon'
  },
  {
    pid: 312,
    user: 'root',
    cpu: 0.0,
    mem: 0.3,
    vsz: 1580,
    rss: 740,
    tty: '?',
    stat: 'Ss',
    start: '21:28',
    time: '0:00',
    command: '/usr/sbin/crond -f'
  },
  {
    pid: 812,
    user: 'root',
    cpu: 0.2,
    mem: 1.2,
    vsz: 6420,
    rss: 2480,
    tty: '?',
    stat: 'Ss',
    start: '21:29',
    time: '0:01',
    command: '/usr/sbin/sshd -D'
  },
  {
    pid: 1180,
    user: 'root',
    cpu: 1.8,
    mem: 3.4,
    vsz: 18420,
    rss: 8940,
    tty: '?',
    stat: 'Rl',
    start: '21:29',
    time: '0:04',
    command: '/usr/bin/ish-jit-engine'
  },
  {
    pid: 1205,
    user: 'root',
    cpu: 0.9,
    mem: 1.6,
    vsz: 4096,
    rss: 2410,
    tty: 'pts/0',
    stat: 'Ss',
    start: '21:29',
    time: '0:02',
    command: '-ash',
    isProtected: true
  }
];

let activeProcessTable: SystemProcessEntry[] = DEFAULT_SYSTEM_PROCESSES.map(p => ({ ...p }));
let nextPidCounter = 1210;
const baselineRssMap = new Map<number, number>(
  DEFAULT_SYSTEM_PROCESSES.map(p => [p.pid, p.rss])
);

export interface SystemTickMetricsInput {
  cpu?: number;
  memoryUsedMb?: number;
  memoryTotalMb?: number;
  isBusy?: boolean;
  activeTask?: string;
}

export interface ProcessStatusMeta {
  label: 'Running' | 'Sleeping' | 'Disk Wait' | 'Stopped' | 'Zombie' | 'Idle';
  tone: 'running' | 'sleeping' | 'waiting' | 'stopped' | 'zombie';
}

export function getProcessStatusMeta(stat: string): ProcessStatusMeta {
  const code = (stat || '').trim().charAt(0).toUpperCase();
  switch (code) {
    case 'R':
      return { label: 'Running', tone: 'running' };
    case 'S':
      return { label: 'Sleeping', tone: 'sleeping' };
    case 'D':
      return { label: 'Disk Wait', tone: 'waiting' };
    case 'T':
      return { label: 'Stopped', tone: 'stopped' };
    case 'Z':
      return { label: 'Zombie', tone: 'zombie' };
    default:
      return { label: 'Idle', tone: 'sleeping' };
  }
}

function advanceElapsedTime(timeStr: string, addSeconds: number): string {
  const parts = timeStr.split(':');
  if (parts.length !== 2) return timeStr;
  const mins = parseInt(parts[0], 10);
  const secs = parseInt(parts[1], 10);
  if (Number.isNaN(mins) || Number.isNaN(secs)) return timeStr;
  const total = mins * 60 + secs + addSeconds;
  const nextMins = Math.floor(total / 60);
  const nextSecs = total % 60;
  return `${nextMins}:${String(nextSecs).padStart(2, '0')}`;
}

function emitProcessUpdate(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ish:processes-updated'));
  }
}

export function getActiveProcesses(): SystemProcessEntry[] {
  return activeProcessTable.map(p => ({ ...p }));
}

export function spawnBackgroundProcess(command: string): SystemProcessEntry {
  nextPidCounter += 1;
  const nowStr = new Date().toTimeString().slice(0, 5);
  const baseRss = 4120 + Math.round(Math.random() * 1400);
  baselineRssMap.set(nextPidCounter, baseRss);
  const entry: SystemProcessEntry = {
    pid: nextPidCounter,
    user: 'root',
    cpu: +(1.2 + Math.random() * 4.5).toFixed(1),
    mem: +((baseRss / 1024 / 512) * 100).toFixed(1),
    vsz: 9640,
    rss: baseRss,
    tty: 'pts/0',
    stat: 'Rl',
    start: nowStr,
    time: '0:00',
    command: command.replace(/\s*&\s*$/, '').trim()
  };
  activeProcessTable = [...activeProcessTable, entry];
  emitProcessUpdate();
  return entry;
}

export function tickSystemProcesses(metrics?: SystemTickMetricsInput): SystemProcessEntry[] {
  const totalMemMb = metrics?.memoryTotalMb && metrics.memoryTotalMb > 0 ? metrics.memoryTotalMb : 512;
  const systemCpu = typeof metrics?.cpu === 'number' ? metrics.cpu : 6.4;
  const isBusy = Boolean(metrics?.isBusy);
  const activeTask = (metrics?.activeTask || '').toLowerCase();

  activeProcessTable = activeProcessTable.map(proc => {
    const baseRss = baselineRssMap.get(proc.pid) ?? proc.rss;
    let nextCpu = proc.cpu;
    let nextRss = proc.rss;
    let nextStat = proc.stat;
    let timeBump = 0;

    if (proc.pid === 1) {
      nextCpu = Number((0.1 + Math.random() * 0.1).toFixed(1));
      nextRss = Math.max(1200, Math.round(baseRss + (Math.random() - 0.5) * 24));
      nextStat = 'Ss';
      if (Math.random() > 0.7) timeBump = 1;
    } else if (proc.pid === 1180) {
      // ish-jit-engine: active during emulation bursts & periodic JIT translations
      const jitTarget = Math.max(0.6, systemCpu * 0.28 + (Math.random() - 0.4) * 1.4);
      nextCpu = Number(Math.min(48, jitTarget).toFixed(1));
      const busySpike = isBusy ? 720 : 0;
      nextRss = Math.max(
        6400,
        Math.round(baseRss + busySpike + (Math.random() - 0.45) * 480)
      );
      nextStat = isBusy || nextCpu >= 1.6 || Math.random() > 0.35 ? 'Rl' : 'Sl';
      timeBump = nextStat.startsWith('R') ? 2 : 0;
    } else if (proc.pid === 1205) {
      // Interactive -ash shell
      const shellTarget = isBusy
        ? Math.max(1.2, systemCpu * 0.52 + (Math.random() - 0.4) * 1.8)
        : 0.4 + Math.random() * 1.1;
      nextCpu = Number(Math.min(65, shellTarget).toFixed(1));
      const busySpike = isBusy ? 460 : 0;
      nextRss = Math.max(
        1800,
        Math.round(baseRss + busySpike + (Math.random() - 0.5) * 240)
      );
      nextStat = isBusy || nextCpu >= 1.3 ? 'R+' : 'Ss';
      timeBump = nextStat.startsWith('R') ? 2 : Math.random() > 0.65 ? 1 : 0;
    } else if (proc.pid >= 1210) {
      // User-spawned background commands (`cmd &`)
      const matchesTask = activeTask.length > 0 && proc.command.toLowerCase().includes(activeTask);
      const bgTarget = (isBusy || matchesTask ? 2.4 : 0.6) + Math.random() * 4.2;
      nextCpu = Number(Math.min(42, bgTarget).toFixed(1));
      nextRss = Math.max(
        2048,
        Math.round(baseRss + (isBusy ? 420 : 0) + (Math.random() - 0.45) * 520)
      );
      nextStat = nextCpu >= 1.5 || isBusy ? 'Rl' : 'S';
      timeBump = nextStat.startsWith('R') ? 2 : 1;
    } else {
      // System daemons (syslogd, udevd, crond, sshd)
      const daemonWake = Math.random() > 0.72 || (isBusy && Math.random() > 0.5);
      nextCpu = Number((daemonWake ? 0.2 + Math.random() * 0.7 : Math.random() * 0.2).toFixed(1));
      nextRss = Math.max(512, Math.round(baseRss + (Math.random() - 0.5) * 90));
      nextStat = daemonWake && nextCpu >= 0.5 ? 'R' : 'Ss';
      timeBump = daemonWake ? 1 : 0;
    }

    const nextMem = Number(((nextRss / 1024 / totalMemMb) * 100).toFixed(1));
    const nextVsz = Math.max(proc.vsz, nextRss + 1400);
    const nextTime = timeBump > 0 ? advanceElapsedTime(proc.time, timeBump) : proc.time;

    return {
      ...proc,
      cpu: nextCpu,
      mem: nextMem,
      rss: nextRss,
      vsz: nextVsz,
      stat: nextStat,
      time: nextTime
    };
  });

  return activeProcessTable.map(p => ({ ...p }));
}

export function killProcessByPid(
  pid: number,
  force = false
): { ok: boolean; killed?: SystemProcessEntry; error?: string } {
  const target = activeProcessTable.find(p => p.pid === pid);
  if (!target) {
    return { ok: false, error: `kill: can't kill pid ${pid}: No such process` };
  }
  if (target.pid === 1 || (target.isProtected && !force)) {
    return {
      ok: false,
      error: `kill: refusing to terminate protected kernel/shell process PID ${pid} (${target.command})`
    };
  }
  activeProcessTable = activeProcessTable.filter(p => p.pid !== pid);
  baselineRssMap.delete(pid);
  emitProcessUpdate();
  return { ok: true, killed: target };
}

export function killProcessesByPattern(pattern: string): {
  killed: SystemProcessEntry[];
  error?: string;
} {
  const clean = pattern.trim().toLowerCase();
  if (!clean) {
    return { killed: [], error: 'pkill: missing pattern' };
  }
  const matches = activeProcessTable.filter(
    p => !p.isProtected && p.command.toLowerCase().includes(clean)
  );
  if (matches.length === 0) {
    return { killed: [], error: `pkill: no killable process matched '${pattern}'` };
  }
  const killedIds = new Set(matches.map(m => m.pid));
  killedIds.forEach(id => baselineRssMap.delete(id));
  activeProcessTable = activeProcessTable.filter(p => !killedIds.has(p.pid));
  emitProcessUpdate();
  return { killed: matches };
}

export function resetDefaultProcesses(): void {
  activeProcessTable = DEFAULT_SYSTEM_PROCESSES.map(p => ({ ...p }));
  baselineRssMap.clear();
  DEFAULT_SYSTEM_PROCESSES.forEach(p => baselineRssMap.set(p.pid, p.rss));
  emitProcessUpdate();
}

export function formatPsOutput(cpuMetric = 6.4): string {
  const header = 'USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND';
  const rows = activeProcessTable.map(proc => {
    let cpuVal = proc.cpu;
    if (proc.pid === 1205 && cpuMetric > 12) {
      cpuVal = Math.max(proc.cpu, Number((cpuMetric * 0.55).toFixed(1)));
    } else if (proc.pid === 1180 && cpuMetric > 12) {
      cpuVal = Math.max(proc.cpu, Number((cpuMetric * 0.25).toFixed(1)));
    }
    return `${proc.user.padEnd(8)} ${String(proc.pid).padStart(5)} ${cpuVal
      .toFixed(1)
      .padStart(4)} ${proc.mem.toFixed(1).padStart(4)} ${String(proc.vsz).padStart(6)} ${String(
      proc.rss
    ).padStart(5)} ${proc.tty.padEnd(8)} ${proc.stat.padEnd(4)} ${proc.start}  ${proc.time.padStart(
      5
    )} ${proc.command}`;
  });
  return [header, ...rows].join('\n');
}

/**
 * Parses standard `ps` / `ps aux` text output into structured process rows.
 */
export function parsePsOutput(psText: string): ParsedPsRow[] {
  const lines = psText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const rows: ParsedPsRow[] = [];
  for (const line of lines) {
    // Skip column header line
    if (/^USER\s+PID\b/i.test(line) || /^PID\s+USER\b/i.test(line)) {
      continue;
    }

    // Standard `ps aux` 11-column format:
    // USER PID %CPU %MEM VSZ RSS TTY STAT START TIME COMMAND...
    const match11 = line.match(
      /^(\S+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/
    );
    if (match11) {
      rows.push({
        user: match11[1],
        pid: parseInt(match11[2], 10),
        cpu: match11[3],
        mem: match11[4],
        vsz: match11[5],
        rss: match11[6],
        tty: match11[7],
        stat: match11[8],
        start: match11[9],
        time: match11[10],
        command: match11[11]
      });
      continue;
    }

    // Fallback compact BusyBox 5-column format: PID USER TIME STAT COMMAND
    const matchCompact = line.match(/^(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/);
    if (matchCompact) {
      rows.push({
        pid: parseInt(matchCompact[1], 10),
        user: matchCompact[2],
        cpu: '0.0',
        mem: '0.2',
        vsz: '-',
        rss: '-',
        tty: '?',
        stat: matchCompact[4],
        start: '-',
        time: matchCompact[3],
        command: matchCompact[5]
      });
    }
  }
  return rows;
}
