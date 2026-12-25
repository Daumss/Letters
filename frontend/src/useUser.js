import { useCallback, useEffect, useState } from 'react';
import { apiFetch, setCsrfToken } from './api';

export function useUser() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch('/api/auth/check');
      setCsrfToken(data.csrf || '');
      setUser(data.hasCookie && data.user ? data.user : null);
    } catch {
      setCsrfToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { user, setUser, loading, refresh };
}
