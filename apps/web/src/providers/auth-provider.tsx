import React, { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/auth-store';
import { authService } from '@/services/auth.service';

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const { setSession, setUser, setProfile, setLoading, setInitialized, reset } = useAuthStore();

  useEffect(() => {
    let isMounted = true;

    async function initializeAuth() {
      try {
        setLoading(true);
        const session = await authService.getSession();
        if (session && isMounted) {
          setSession(session);
          setUser(session.user);
          const profile = await authService.getProfile(session.user.id);
          if (isMounted) {
            setProfile(profile);
          }
        } else if (isMounted) {
          reset();
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
        if (isMounted) {
          reset();
        }
      } finally {
        if (isMounted) {
          setLoading(false);
          setInitialized(true);
        }
      }
    }

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'SIGNED_IN' && session) {
        setSession(session);
        setUser(session.user);
        try {
          const profile = await authService.getProfile(session.user.id);
          if (isMounted) {
            setProfile(profile);
          }
        } catch (e) {
          console.error('Error fetching profile on SIGNED_IN:', e);
        }
      } else if (event === 'SIGNED_OUT') {
        reset();
      } else if (event === 'TOKEN_REFRESHED' && session) {
        setSession(session);
        setUser(session.user);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [setSession, setUser, setProfile, setLoading, setInitialized, reset]);

  return <>{children}</>;
}
