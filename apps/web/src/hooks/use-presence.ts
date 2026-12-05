import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';

/**
 * Returns true if the user should be considered online:
 *   - last_seen_at within the past 75 seconds
 *   - status is not 'offline'
 */
export function isOnline(
  lastSeenAt: string | null,
  status: string | null
): boolean {
  if (!lastSeenAt || status === 'offline') return false;
  const diff = Date.now() - new Date(lastSeenAt).getTime();
  return diff <= 75_000;
}

/**
 * Keeps user_presence up to date:
 *   - Upserts status=online + last_seen_at=now() immediately and every 30s
 *   - On window "beforeunload", writes status=offline via sendBeacon / sync fetch
 *
 * Only active while the user is logged in.
 */
export function usePresenceHeartbeat() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.id) return;

    const userId = user.id;
    let accessToken = '';

    void supabase.auth.getSession().then(({ data }) => {
      accessToken = data.session?.access_token || '';
    });
    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      accessToken = session?.access_token || '';
    });

    async function heartbeat(forcedStatus?: 'online' | 'away' | 'offline') {
      const currentStatus = forcedStatus || (document.hidden ? 'away' : 'online');
      await supabase.from('user_presence').upsert(
        {
          user_id: userId,
          status: currentStatus,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    }

    // Immediate ping on mount
    heartbeat();

    const interval = setInterval(() => heartbeat(), 30_000);

    const handleVisibility = () => {
      heartbeat(document.hidden ? 'away' : 'online');
    };
    document.addEventListener('visibilitychange', handleVisibility);

    function handleUnload() {
      // Best-effort: synchronous XHR using the user's JWT so RLS allows marking offline
      const url = `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/user_presence?on_conflict=user_id`;
      const payload = JSON.stringify({
        user_id: userId,
        status: 'offline',
        last_seen_at: new Date().toISOString(),
      });
      const headers = {
        'Content-Type': 'application/json',
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
        Authorization: `Bearer ${accessToken || import.meta.env.VITE_SUPABASE_ANON_KEY || ''}`,
        Prefer: 'resolution=merge-duplicates',
      };

      try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url, false /* synchronous */);
        Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
        xhr.send(payload);
      } catch {
        // Silently ignore — page is unloading
      }
    }

    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(interval);
      authSub.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [user?.id]);
}
