import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Loader2, Mail, KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { authService } from '@/services/auth.service';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const redirectParam = searchParams.get('redirect');
  const redirectTarget =
    (inviteToken ? `/invite/${inviteToken}` : null) ||
    redirectParam ||
    (location.state as { from?: { pathname?: string } })?.from?.pathname ||
    '/w/default';
  const [loginMode, setLoginMode] = useState<'password' | 'email-otp'>('password');
  const [isLoading, setIsLoading] = useState(false);

  // Email OTP Login states
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onPasswordSubmit = async (values: LoginFormValues) => {
    setIsLoading(true);
    try {
      await authService.signIn({
        email: values.email,
        password: values.password,
      });
      toast.success('Signed in successfully');
      navigate(redirectTarget);
    } catch (error: unknown) {
      const err = error as Error;
      if (err?.message?.toLowerCase().includes('email not confirmed')) {
        toast.error('Your email is not verified yet. Please check your inbox for the OTP code or use Email OTP login.');
      } else {
        toast.error(err?.message || 'Failed to sign in. Please check your credentials.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpEmail || !otpEmail.includes('@')) {
      toast.error('Please enter a valid email address.');
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: otpEmail.trim().toLowerCase(),
        options: {
          shouldCreateUser: false,
        },
      });
      if (error) {
        if (error.message.toLowerCase().includes('signups not allowed') || error.message.toLowerCase().includes('user not found')) {
          toast.error('No account found with this email. Please sign up first.');
        } else {
          throw error;
        }
        return;
      }
      setOtpSent(true);
      setResendCooldown(60);
      toast.success(`6-digit OTP sent from invites@solapurlive247.in to ${otpEmail}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send OTP code.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.trim().length < 6) {
      toast.error('Please enter the 6-digit OTP code.');
      return;
    }
    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: otpEmail.trim().toLowerCase(),
        token: otpCode.trim(),
        type: 'email',
      });
      if (error) throw error;
      toast.success('Signed in successfully!');
      navigate(redirectTarget);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full shadow-lg border-border">
      <CardHeader className="space-y-1 text-center">
        <CardTitle className="text-2xl font-bold tracking-tight">Sign in</CardTitle>
        <CardDescription>
          Access your enterprise workspace with verified email
        </CardDescription>

        {/* Mode Toggle */}
        <div className="flex rounded-lg bg-muted p-1 mt-3">
          <button
            type="button"
            onClick={() => setLoginMode('password')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-all ${
              loginMode === 'password'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Password
          </button>
          <button
            type="button"
            onClick={() => setLoginMode('email-otp')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md transition-all ${
              loginMode === 'email-otp'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Email OTP
          </button>
        </div>
      </CardHeader>

      <CardContent>
        {loginMode === 'password' ? (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onPasswordSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email address</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="name@company.com"
                        autoComplete="email"
                        disabled={isLoading}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center justify-between">
                      <FormLabel>Password</FormLabel>
                      <Link
                        to="/forgot-password"
                        className="text-xs text-primary hover:underline font-medium"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder="••••••••"
                        autoComplete="current-password"
                        disabled={isLoading}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Sign In with Password
              </Button>
            </form>
          </Form>
        ) : (
          <div>
            {!otpSent ? (
              <form onSubmit={handleSendEmailOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="otp-email" className="text-xs font-medium text-foreground">
                    Registered Email address
                  </label>
                  <Input
                    id="otp-email"
                    type="email"
                    placeholder="name@company.com"
                    autoComplete="email"
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                    disabled={isLoading}
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    A 6-digit verification code will be sent from <strong>invites@solapurlive247.in</strong>
                  </p>
                </div>

                <Button type="submit" className="w-full" disabled={isLoading || !otpEmail}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Send 6-Digit OTP
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyEmailOtp} className="space-y-4">
                <div className="rounded-md bg-muted/60 p-2.5 text-xs text-center text-muted-foreground">
                  OTP sent to <strong className="text-foreground">{otpEmail}</strong>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode('');
                    }}
                    className="ml-2 text-primary font-semibold hover:underline"
                  >
                    Change
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-otp" className="text-xs font-medium text-foreground">
                    6-Digit OTP Code
                  </label>
                  <Input
                    id="login-otp"
                    type="text"
                    placeholder="123456"
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    className="text-center font-mono tracking-widest text-lg font-bold"
                    autoFocus
                    required
                    disabled={isLoading}
                  />
                </div>

                <Button type="submit" className="w-full" disabled={isLoading || otpCode.length < 6}>
                  {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Verify & Sign In
                </Button>

                <div className="text-xs text-center text-muted-foreground flex items-center justify-center gap-2">
                  <span>Didn&apos;t receive code?</span>
                  <button
                    type="button"
                    onClick={handleSendEmailOtp}
                    disabled={resendCooldown > 0 || isLoading}
                    className="text-primary font-semibold hover:underline disabled:opacity-50"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </CardContent>

      <CardFooter className="flex justify-center border-t border-border pt-4 text-xs text-muted-foreground">
        Don&apos;t have an account?{' '}
        <Link
          to={`/register${location.search}`}
          className="ml-1 text-primary font-semibold hover:underline"
        >
          Sign up
        </Link>
      </CardFooter>
    </Card>
  );
}
