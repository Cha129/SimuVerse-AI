import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchAiStatus, type AiStatus } from './api';

interface AiStatusContextValue {
  status: AiStatus;
  loading: boolean;
  refresh: () => Promise<void>;
}

const defaultStatus: AiStatus = {
  mode: 'demo',
  configured: false,
  reachable: false,
  model: null,
  imageAnalysis: false,
  reason: 'Checking the server…',
};

const AiStatusContext = createContext<AiStatusContextValue>({
  status: defaultStatus,
  loading: true,
  refresh: async () => undefined,
});

export function AiStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AiStatus>(defaultStatus);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    const next = await fetchAiStatus();
    setStatus(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ status, loading, refresh }), [status, loading, refresh]);
  return <AiStatusContext.Provider value={value}>{children}</AiStatusContext.Provider>;
}

export function useAiStatus(): AiStatusContextValue {
  return useContext(AiStatusContext);
}
