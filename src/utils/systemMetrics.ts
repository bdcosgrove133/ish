import { useState, useEffect, useRef } from 'react';

export const SYSTEM_ACTIVITY_EVENT = 'ish:system-activity';

export interface PerformanceHistoryPoint {
  timestamp: number;
  timeLabel: string;
  cpu: number;
  memoryPercent: number;
  memoryUsedMb: number;
  activeTask: string;
}

export interface SystemPerformanceMetrics {
  cpu: number;
  cpuHistory: number[];
  memoryUsedMb: number;
  memoryTotalMb: number;
  memoryPercent: number;
  memoryHistory: number[];
  performanceHistory: PerformanceHistoryPoint[];
  swapUsedMb: number;
  swapTotalMb: number;
  loadAvg: [number, number, number];
  uptimeSeconds: number;
  processCount: number;
  activeTask: string;
  isBusy: boolean;
}

interface ActivityPayload {
  command: string;
}

interface LoadProfile {
  cpuDelta: number;
  memDelta: number;
  durationMs: number;
  label: string;
}

export function notifySystemActivity(command: string): void {
  const trimmed = command.trim();
  if (!trimmed) return;
  window.dispatchEvent(
    new CustomEvent<ActivityPayload>(SYSTEM_ACTIVITY_EVENT, {
      detail: { command: trimmed }
    })
  );
}

function getCommandLoadProfile(command: string): LoadProfile {
  const normalized = command.trim().toLowerCase();
  const shortLabel = command.trim().split(/\s+/).slice(0, 2).join(' ');

  if (normalized.startsWith('apk ')) {
    return {
      cpuDelta: 36,
      memDelta: 24,
      durationMs: 4500,
      label: shortLabel
    };
  }

  if (/^(nmap|sqlmap|hydra|john|aircrack-ng|nikto|tcpdump)\b/.test(normalized)) {
    return {
      cpuDelta: 46,
      memDelta: 32,
      durationMs: 5500,
      label: shortLabel
    };
  }

  if (/^(openssl|python3?|node|js|strace|objdump|readelf|strings)\b/.test(normalized)) {
    return {
      cpuDelta: 28,
      memDelta: 18,
      durationMs: 4000,
      label: shortLabel
    };
  }

  if (/^(curl|git|sqlite3?|pip3?|htop|cmatrix|tree)\b/.test(normalized)) {
    return {
      cpuDelta: 18,
      memDelta: 12,
      durationMs: 3200,
      label: shortLabel
    };
  }

  return {
    cpuDelta: 8,
    memDelta: 4,
    durationMs: 2200,
    label: shortLabel || 'ash'
  };
}

export function formatUptimeString(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${hrs}h ${mins}m ${secs}s`;
}

function formatChartTimeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

const TOTAL_MEMORY_MB = 512;
const TOTAL_SWAP_MB = 128;
const HISTORY_POINTS = 60;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function useLiveSystemMetrics(
  installedPackagesCount: number,
  vfsItemCount = 24
): SystemPerformanceMetrics {
  const baseMem = clamp(
    116 + installedPackagesCount * 2.4 + Math.min(36, vfsItemCount * 0.45),
    112,
    380
  );

  const [metrics, setMetrics] = useState<SystemPerformanceMetrics>(() => {
    const now = Date.now();
    const initPerfHist: PerformanceHistoryPoint[] = Array.from(
      { length: HISTORY_POINTS },
      (_, i) => {
        const ts = now - (HISTORY_POINTS - 1 - i) * 1000;
        const cpuVal = Number((6.2 + Math.sin(i * 0.38) * 2.2 + (i % 4) * 0.45).toFixed(1));
        const memMb = Number((126 + Math.cos(i * 0.25) * 2.4).toFixed(1));
        const memPct = Number(((memMb / TOTAL_MEMORY_MB) * 100).toFixed(1));
        return {
          timestamp: ts,
          timeLabel: formatChartTimeLabel(ts),
          cpu: cpuVal,
          memoryPercent: memPct,
          memoryUsedMb: memMb,
          activeTask: 'ash (idle)'
        };
      }
    );

    const lastPoint = initPerfHist[initPerfHist.length - 1];

    return {
      cpu: lastPoint.cpu,
      cpuHistory: initPerfHist.map(p => p.cpu),
      memoryUsedMb: lastPoint.memoryUsedMb,
      memoryTotalMb: TOTAL_MEMORY_MB,
      memoryPercent: lastPoint.memoryPercent,
      memoryHistory: initPerfHist.map(p => p.memoryPercent),
      performanceHistory: initPerfHist,
      swapUsedMb: 4.2,
      swapTotalMb: TOTAL_SWAP_MB,
      loadAvg: [0.09, 0.06, 0.04],
      uptimeSeconds: 5040,
      processCount: 8 + Math.min(installedPackagesCount, 8),
      activeTask: 'ash (idle)',
      isBusy: false
    };
  });

  const pkgCountRef = useRef(installedPackagesCount);
  pkgCountRef.current = installedPackagesCount;

  const baseMemRef = useRef(baseMem);
  baseMemRef.current = baseMem;

  const cpuBurstRef = useRef(0);
  const memBurstRef = useRef(0);
  const burstUntilRef = useRef(0);
  const activeTaskRef = useRef('ash (idle)');
  const startMsRef = useRef(Date.now());

  useEffect(() => {
    const handleActivity = (event: Event) => {
      const custom = event as CustomEvent<ActivityPayload>;
      const cmd = custom.detail?.command;
      if (!cmd) return;

      const profile = getCommandLoadProfile(cmd);
      cpuBurstRef.current = clamp(Math.max(cpuBurstRef.current * 0.5, 0) + profile.cpuDelta, 0, 82);
      memBurstRef.current = clamp(Math.max(memBurstRef.current * 0.6, 0) + profile.memDelta, 0, 140);
      burstUntilRef.current = Date.now() + profile.durationMs;
      activeTaskRef.current = profile.label;

      // Immediate responsive uptick so user sees instant spike reaction
      setMetrics(prev => {
        const now = Date.now();
        const spikedCpu = Number(clamp(prev.cpu + profile.cpuDelta * 0.65, 2.0, 97.5).toFixed(1));
        const spikedMem = Number(
          clamp(prev.memoryUsedMb + profile.memDelta * 0.45, 96, TOTAL_MEMORY_MB - 16).toFixed(1)
        );
        const spikedMemPct = Number(((spikedMem / TOTAL_MEMORY_MB) * 100).toFixed(1));

        const nextPoint: PerformanceHistoryPoint = {
          timestamp: now,
          timeLabel: formatChartTimeLabel(now),
          cpu: spikedCpu,
          memoryPercent: spikedMemPct,
          memoryUsedMb: spikedMem,
          activeTask: profile.label
        };

        const last = prev.performanceHistory[prev.performanceHistory.length - 1];
        const replaceLatest = last && now - last.timestamp < 500;
        const nextPerfHistory = replaceLatest
          ? [...prev.performanceHistory.slice(0, -1), nextPoint]
          : [...prev.performanceHistory.slice(-(HISTORY_POINTS - 1)), nextPoint];

        return {
          ...prev,
          cpu: spikedCpu,
          cpuHistory: replaceLatest
            ? [...prev.cpuHistory.slice(0, -1), spikedCpu]
            : [...prev.cpuHistory.slice(-(HISTORY_POINTS - 1)), spikedCpu],
          memoryUsedMb: spikedMem,
          memoryPercent: spikedMemPct,
          memoryHistory: replaceLatest
            ? [...prev.memoryHistory.slice(0, -1), spikedMemPct]
            : [...prev.memoryHistory.slice(-(HISTORY_POINTS - 1)), spikedMemPct],
          performanceHistory: nextPerfHistory,
          activeTask: profile.label,
          isBusy: true
        };
      });
    };

    window.addEventListener(SYSTEM_ACTIVITY_EVENT, handleActivity);
    return () => window.removeEventListener(SYSTEM_ACTIVITY_EVENT, handleActivity);
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      const isActive = now < burstUntilRef.current;

      if (!isActive) {
        cpuBurstRef.current *= 0.52;
        memBurstRef.current *= 0.68;
        if (cpuBurstRef.current < 0.8) {
          cpuBurstRef.current = 0;
          activeTaskRef.current = 'ash (idle)';
        }
        if (memBurstRef.current < 0.6) {
          memBurstRef.current = 0;
        }
      } else {
        cpuBurstRef.current *= 0.86;
        memBurstRef.current *= 0.92;
      }

      const idleJitter = (Math.random() - 0.46) * 3.8 + Math.sin(now / 3200) * 2.1;
      const targetCpu = clamp(5.8 + idleJitter + cpuBurstRef.current, 1.4, 98.6);
      const memWave = Math.sin(now / 5000) * 1.4 + (Math.random() - 0.5) * 1.2;
      const targetMem = clamp(baseMemRef.current + memWave + memBurstRef.current, 96, TOTAL_MEMORY_MB - 12);

      setMetrics(prev => {
        const nextCpu = Number(clamp(prev.cpu * 0.42 + targetCpu * 0.58, 1.2, 98.9).toFixed(1));
        const nextMem = Number(
          clamp(prev.memoryUsedMb * 0.48 + targetMem * 0.52, 96, TOTAL_MEMORY_MB - 12).toFixed(1)
        );
        const nextMemPct = Number(((nextMem / TOTAL_MEMORY_MB) * 100).toFixed(1));

        const nextCpuHist = [...prev.cpuHistory.slice(-(HISTORY_POINTS - 1)), nextCpu];
        const nextMemHist = [...prev.memoryHistory.slice(-(HISTORY_POINTS - 1)), nextMemPct];
        const nextPerfHist = [
          ...prev.performanceHistory.slice(-(HISTORY_POINTS - 1)),
          {
            timestamp: now,
            timeLabel: formatChartTimeLabel(now),
            cpu: nextCpu,
            memoryPercent: nextMemPct,
            memoryUsedMb: nextMem,
            activeTask: activeTaskRef.current
          }
        ];

        const recentCpuSlice = nextCpuHist.slice(-16);
        const avgCpu = recentCpuSlice.reduce((sum, n) => sum + n, 0) / recentCpuSlice.length;
        const load1 = Number(clamp(avgCpu / 32, 0.02, 3.8).toFixed(2));
        const load5 = Number(clamp(prev.loadAvg[1] * 0.92 + load1 * 0.08, 0.02, 3.2).toFixed(2));
        const load15 = Number(clamp(prev.loadAvg[2] * 0.97 + load1 * 0.03, 0.01, 2.8).toFixed(2));

        const swapTarget = nextMem > 220 ? (nextMem - 200) * 0.16 : 4.2;
        const nextSwap = Number(clamp(prev.swapUsedMb * 0.7 + swapTarget * 0.3, 2.0, TOTAL_SWAP_MB).toFixed(1));

        return {
          cpu: nextCpu,
          cpuHistory: nextCpuHist,
          memoryUsedMb: nextMem,
          memoryTotalMb: TOTAL_MEMORY_MB,
          memoryPercent: nextMemPct,
          memoryHistory: nextMemHist,
          performanceHistory: nextPerfHist,
          swapUsedMb: nextSwap,
          swapTotalMb: TOTAL_SWAP_MB,
          loadAvg: [load1, load5, load15],
          uptimeSeconds: Math.floor((now - startMsRef.current) / 1000) + 5040,
          processCount: 8 + Math.min(pkgCountRef.current, 8) + (isActive ? 1 : 0),
          activeTask: activeTaskRef.current,
          isBusy: isActive || cpuBurstRef.current > 3
        };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  return metrics;
}
