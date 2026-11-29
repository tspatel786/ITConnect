import React, { useEffect, useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { AccessDeniedPage } from '@/pages/access-denied';
import { Loader2 } from 'lucide-react';

export function SuperAdminGuard() {
  const { user, isInitialized, isLoading } = useAuth();
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function checkRole() {
      if (!user) {
        if (mounted) {
          setIsSuperAdmin(false);
          setChecking(false);
        }
        return;
      }

      try {
        // Query platform_admins table directly
        const { data, error } = await (supabase as unknown as {
          from: (t: string) => {
            select: (cols: string) => {
              eq: (c: string, v: string) => {
                maybeSingle: () => Promise<{ data: { role?: string } | null; error: unknown }>;
              };
            };
          };
        })
          .from('platform_admins')
          .select('role')
          .eq('user_id', user.id)
          .maybeSingle();

        if (mounted) {
          if (!error && data) {
            setIsSuperAdmin(true);
          } else {
            // Check fallback RPC is_super_admin
            const { data: rpcVal } = await (supabase as unknown as {
              rpc: (fn: string) => Promise<{ data: boolean | null }>;
            }).rpc('is_super_admin');
            setIsSuperAdmin(Boolean(rpcVal));
          }
          setChecking(false);
        }
      } catch {
        if (mounted) {
          setIsSuperAdmin(false);
          setChecking(false);
        }
      }
    }

    if (isInitialized && !isLoading) {
      checkRole();
    }

    return () => {
      mounted = false;
    };
  }, [user, isInitialized, isLoading]);

  if (!isInitialized || isLoading || checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isSuperAdmin) {
    return (
      <AccessDeniedPage
        message="Platform Super Admin clearance is required to view this area. Only designated system administrators may access global platform controls."
      />
    );
  }

  return <Outlet />;
}
