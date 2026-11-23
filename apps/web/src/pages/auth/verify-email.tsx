import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    async function checkVerificationToken() {
      try {
        const hash = window.location.hash;
        if (hash && hash.includes('access_token')) {
          const { error } = await supabase.auth.getSession();
          if (error) throw error;
          setStatus('success');
          timeoutId = setTimeout(() => {
            navigate('/login');
          }, 3000);
        } else {
          // Check query parameters or current session
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            setStatus('success');
            timeoutId = setTimeout(() => {
              navigate('/login');
            }, 3000);
          } else {
            setStatus('error');
            setErrorMessage('No verification token found in URL or token has expired.');
          }
        }
      } catch (err: unknown) {
        setStatus('error');
        setErrorMessage((err as Error)?.message || 'Email verification failed.');
      }
    }

    checkVerificationToken();

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="w-full max-w-md shadow-lg border-border text-center">
        <CardHeader className="space-y-3">
          {status === 'verifying' && (
            <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          )}
          {status === 'success' && (
            <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          )}
          {status === 'error' && (
            <div className="mx-auto h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
              <XCircle className="h-6 w-6" />
            </div>
          )}

          <CardTitle className="text-2xl font-bold tracking-tight">
            {status === 'verifying' && 'Verifying Email'}
            {status === 'success' && 'Email Verified!'}
            {status === 'error' && 'Verification Failed'}
          </CardTitle>

          <CardDescription>
            {status === 'verifying' && 'Please wait while we confirm your email address...'}
            {status === 'success' && 'Your email has been verified. Redirecting you to login in 3 seconds...'}
            {status === 'error' && (errorMessage || 'We were unable to verify your email.')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {status === 'success' && (
            <p className="text-xs text-muted-foreground">
              If you are not redirected automatically, click below.
            </p>
          )}
        </CardContent>

        <CardFooter className="flex justify-center border-t border-border pt-4">
          <Link to="/login" className="w-full">
            <Button variant={status === 'error' ? 'destructive' : 'default'} className="w-full">
              Go to Login
            </Button>
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
