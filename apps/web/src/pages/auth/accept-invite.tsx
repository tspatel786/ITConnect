import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, MailCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();
  const token = searchParams.get('token');

  const [status, setStatus] = useState<'idle' | 'accepting' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !token || !user || status !== 'idle') return;

    const accept = async () => {
      setStatus('accepting');
      try {
        const { data, error } = await supabase.functions.invoke('accept-invitation', {
          body: { token },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        setWorkspaceId(data?.workspace_id ?? null);
        setStatus('success');
        setMessage('Invitation accepted! Welcome to the workspace.');
      } catch (err) {
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Invalid or expired invitation.');
      }
    };

    void accept();
  }, [authLoading, token, user, status]);

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-background">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <XCircle className="h-10 w-10 text-destructive mx-auto mb-2" />
            <CardTitle>Missing Invitation Token</CardTitle>
            <CardDescription>This invitation link appears to be incomplete.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate('/login')}>Go to Login</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          {status === 'success' ? (
            <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
          ) : status === 'error' ? (
            <XCircle className="h-10 w-10 text-destructive mx-auto mb-2" />
          ) : status === 'accepting' || authLoading ? (
            <Loader2 className="h-10 w-10 text-primary animate-spin mx-auto mb-2" />
          ) : (
            <MailCheck className="h-10 w-10 text-primary mx-auto mb-2" />
          )}
          <CardTitle>
            {status === 'success'
              ? 'You’re in!'
              : status === 'error'
              ? 'Invitation Error'
              : !user && !authLoading
              ? 'Accept Workspace Invitation'
              : 'Joining Workspace...'}
          </CardTitle>
          <CardDescription>
            {message ||
              (!user && !authLoading
                ? 'Sign in or create an account to accept your invitation.'
                : 'Verifying your invitation token...')}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center gap-2">
          {!authLoading && !user && (
            <>
              <Button onClick={() => navigate(`/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`)}>
                Sign In
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate(`/register?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`)}
              >
                Create Account
              </Button>
            </>
          )}
          {status === 'success' && (
            <Button onClick={() => navigate(workspaceId ? `/w/${workspaceId}` : '/')}>
              Open Workspace
            </Button>
          )}
          {status === 'error' && (
            <Button variant="outline" onClick={() => navigate('/login')}>
              Back to Login
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
