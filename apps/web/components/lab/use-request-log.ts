'use client';

import { useCallback, useState } from 'react';

import { labFetch, toEntry, type LabResponse, type LogEntry } from '@/lib/lab/request-log';

const MAX_ENTRIES = 50;

/** Per-panel request log: `send` performs an instrumented request and records it. */
export function useRequestLog() {
  const [entries, setEntries] = useState<LogEntry[]>([]);

  const record = useCallback((res: LabResponse) => {
    setEntries((prev) => [toEntry(res), ...prev].slice(0, MAX_ENTRIES));
  }, []);

  const send = useCallback(
    async <T = unknown>(
      method: string,
      url: string,
      init?: RequestInit,
    ): Promise<LabResponse<T>> => {
      const res = await labFetch<T>(method, url, init);
      record(res);
      return res;
    },
    [record],
  );

  const clear = useCallback(() => setEntries([]), []);

  return { entries, send, record, clear };
}
