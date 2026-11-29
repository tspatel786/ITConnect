import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Phone, ArrowRight, Loader2, ShieldCheck, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { COUNTRY_CODES, formatE164, phoneAuthService } from '@/services/phone-auth.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

const MAX_ATTEMPTS = 5;

export function PhoneLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: { pathname?: string } })?.from?.pathname;

  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const t = setTimeout(() => setResendSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendSeconds]);

  const e164Phone = formatE164(countryCode, phoneNumber);
  const isLocked = lockedUntil !== null && Date.now() < lockedUntil;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      toast.error('Too many attempts. Please wait before trying again.');
      return;
    }
    setLoading(true);
    try {
      await phoneAuthService.sendOtp(e164Phone);
      setStep('otp');
      setResendSeconds(30);
      setAttempts(0);
      toast.success(`OTP sent to ${e164Phone}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      toast.error('Account temporarily locked due to too many invalid attempts.');
      return;
    }
    setLoading(true);
    try {
      await phoneAuthService.verifyOtp(e164Phone, otp);
      toast.success('Signed in successfully!');
      navigate(redirectTarget || '/onboarding');
    } catch (err) {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      if (nextAttempts >= MAX_ATTEMPTS) {
        setLockedUntil(Date.now() + 5 * 60 * 1000);
        toast.error('Maximum OTP attempts reached. Locked for 5 minutes.');
      } else {
        toast.error(
          err instanceof Error
            ? `${err.message} (${MAX_ATTEMPTS - nextAttempts} attempts left)`
            : 'Invalid OTP'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendSeconds > 0 || loading) return;
    setLoading(true);
    try {
      await phoneAuthService.sendOtp(e164Phone);
      setResendSeconds(30);
      toast.success('OTP resent!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to resend OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md border-border shadow-lg">
      <CardHeader className="space-y-1 text-center">
        <div className="mx-auto h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-1">
          <Phone className="h-5 w-5" />
        </div>
        <CardTitle className="text-2xl font-bold">
          {step === 'phone' ? 'Sign in with Phone' : 'Enter Verification Code'}
        </CardTitle>
        <CardDescription>
          {step === 'phone'
            ? 'Use your mobile number for Personal or Company chats'
            : `We sent a 6-digit OTP to ${e164Phone}`}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="country-code">Country</Label>
              <Select value={countryCode} onValueChange={setCountryCode}>
                <SelectTrigger id="country-code">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRY_CODES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.flag} {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone-number">Mobile Number</Label>
              <div className="flex gap-2">
                <div className="h-10 px-3 rounded-md border border-input bg-muted/50 flex items-center text-sm font-mono shrink-0">
                  {countryCode}
                </div>
                <Input
                  id="phone-number"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="9876543210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
            </div>

            <Button type="submit" className="w-full gap-2" disabled={loading || phoneNumber.length < 7}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              Send OTP
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="otp-input">6-Digit OTP</Label>
              <Input
                id="otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center text-lg tracking-[0.4em] font-mono"
                autoFocus
                required
              />
            </div>

            <Button type="submit" className="w-full gap-2" disabled={loading || otp.length !== 6 || isLocked}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Verify & Continue
            </Button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                className="text-muted-foreground hover:underline"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                }}
              >
                Change number
              </button>
              <button
                type="button"
                disabled={resendSeconds > 0 || loading}
                onClick={() => void handleResend()}
                className="inline-flex items-center gap-1 text-primary disabled:text-muted-foreground hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}
      </CardContent>

      <CardFooter className="justify-center border-t border-border pt-4 text-xs text-muted-foreground">
        Prefer email?{' '}
        <Link to="/login" className="ml-1 text-primary font-medium hover:underline">
          Sign in with Email
        </Link>
      </CardFooter>
    </Card>
  );
}
