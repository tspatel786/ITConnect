import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Loader2, MailCheck, ShieldCheck, RefreshCw } from 'lucide-react';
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

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Full name must be at least 2 characters'),
    email: z.string().email('Please enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const prefilledEmail = searchParams.get('email') || '';
  const redirectParam = searchParams.get('redirect');
  const postAuthRedirect =
    (inviteToken ? `/invite/${inviteToken}` : null) || redirectParam || '/onboarding';

  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: prefilledEmail,
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setIsLoading(true);
    try {
      await authService.signUp({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
      });
      setSubmittedEmail(values.email);
      setIsSuccess(true);
      setResendCooldown(60);
      toast.success('Registration initiated! Please enter the OTP sent to your email.');
    } catch (error: unknown) {
      const err = error as Error;
      toast.error(err?.message || 'Failed to create account.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode || otpCode.trim().length < 6) {
      toast.error('Please enter the 6-digit OTP code.');
      return;
    }
    setIsVerifying(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: submittedEmail.trim().toLowerCase(),
        token: otpCode.trim(),
        type: 'signup',
      });
      if (error) throw error;
      toast.success('Email verified successfully! Welcome to ITConnect.');
      navigate(postAuthRedirect);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid or expired OTP code.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    setIsVerifying(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: submittedEmail.trim().toLowerCase(),
      });
      if (error) throw error;
      setResendCooldown(60);
      toast.success('New OTP sent to your email.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to resend OTP.');
    } finally {
      setIsVerifying(false);
    }
  };

  if (isSuccess) {
    return (
      <Card className="w-full shadow-lg border-border text-center">
        <CardHeader className="space-y-3">
          <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">Enter Verification OTP</CardTitle>
          <CardDescription className="max-w-xs mx-auto text-sm">
            We sent a 6-digit verification code from <strong className="text-foreground">invites@solapurlive247.in</strong> to{' '}
            <span className="font-semibold text-foreground">{submittedEmail}</span>.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleVerifyOtp} className="space-y-4 max-w-xs mx-auto">
            <div className="space-y-1.5 text-left">
              <label htmlFor="otp-input" className="text-xs font-medium text-foreground">
                6-Digit OTP Code
              </label>
              <Input
                id="otp-input"
                type="text"
                placeholder="123456"
                maxLength={8}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                className="text-center font-mono tracking-widest text-lg font-bold"
                autoFocus
                required
                disabled={isVerifying}
              />
            </div>

            <Button type="submit" className="w-full" disabled={isVerifying || otpCode.length < 6}>
              {isVerifying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Verify OTP & Sign In
            </Button>

            <div className="pt-2 text-xs text-muted-foreground flex items-center justify-center gap-2">
              <span>Didn&apos;t receive code?</span>
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || isVerifying}
                className="text-primary font-semibold hover:underline disabled:opacity-50"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        </CardContent>

        <CardFooter className="flex justify-center border-t border-border pt-4">
          <Link to="/login" className="text-xs text-muted-foreground hover:underline">
            Back to Sign In
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="w-full shadow-lg border-border">
      <CardHeader className="space-y-1 text-center">
        <CardTitle className="text-2xl font-bold tracking-tight">Create an account</CardTitle>
        <CardDescription>
          Get started with your team on ITConnect enterprise platform
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Jane Doe"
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
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Work email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="jane@company.com"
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
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="Min. 8 characters"
                      autoComplete="new-password"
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
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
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
              Create Account
            </Button>
          </form>
        </Form>
      </CardContent>
      <CardFooter className="flex justify-center border-t border-border pt-4 text-xs text-muted-foreground">
        Already have an account?{' '}
        <Link
          to={`/login${location.search}`}
          className="ml-1 text-primary font-semibold hover:underline"
        >
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
