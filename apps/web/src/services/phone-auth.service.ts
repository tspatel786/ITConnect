import { supabase } from '@/lib/supabase';

export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)', flag: '🇮🇳' },
  { code: '+1', label: 'US / Canada (+1)', flag: '🇺🇸' },
  { code: '+44', label: 'UK (+44)', flag: '🇬🇧' },
  { code: '+971', label: 'UAE (+971)', flag: '🇦🇪' },
  { code: '+65', label: 'Singapore (+65)', flag: '🇸🇬' },
  { code: '+61', label: 'Australia (+61)', flag: '🇦🇺' },
  { code: '+49', label: 'Germany (+49)', flag: '🇩🇪' },
];

export function formatE164(countryCode: string, localNumber: string): string {
  const digits = localNumber.replace(/\D/g, '');
  const cleanCode = countryCode.startsWith('+') ? countryCode : `+${countryCode}`;
  return `${cleanCode}${digits}`;
}

export const phoneAuthService = {
  async sendOtp(e164Phone: string): Promise<void> {
    if (!/^\+[1-9]\d{6,14}$/.test(e164Phone)) {
      throw new Error('Please enter a valid mobile number.');
    }
    const { error } = await supabase.auth.signInWithOtp({
      phone: e164Phone,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
  },

  async verifyOtp(e164Phone: string, token: string) {
    const cleanOtp = token.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      throw new Error('Please enter the 6-digit OTP.');
    }
    const { data, error } = await supabase.auth.verifyOtp({
      phone: e164Phone,
      token: cleanOtp,
      type: 'sms',
    });
    if (error) throw error;

    if (data.user) {
      await supabase
        .from('profiles')
        .update({
          phone: e164Phone,
          phone_verified_at: new Date().toISOString(),
        })
        .eq('id', data.user.id);

      await this.registerCurrentSession(data.user.id);
    }
    return data;
  },

  async linkPhone(e164Phone: string) {
    const { data, error } = await supabase.auth.updateUser({ phone: e164Phone });
    if (error) throw error;
    return data;
  },

  async verifyPhoneChange(e164Phone: string, token: string) {
    const { data, error } = await supabase.auth.verifyOtp({
      phone: e164Phone,
      token: token.replace(/\D/g, ''),
      type: 'phone_change',
    });
    if (error) throw error;
    if (data.user) {
      await supabase
        .from('profiles')
        .update({
          phone: e164Phone,
          phone_verified_at: new Date().toISOString(),
        })
        .eq('id', data.user.id);
    }
    return data;
  },

  async linkEmail(email: string) {
    const { data, error } = await supabase.auth.updateUser({ email: email.trim().toLowerCase() });
    if (error) throw error;
    return data;
  },

  async registerCurrentSession(userId: string) {
    try {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
      const deviceName = /Mobile|Android|iPhone/i.test(ua) ? 'Mobile Browser' : 'Web Browser';
      await (supabase as unknown as { from: (t: string) => { insert: (r: unknown) => Promise<unknown> } })
        .from('user_sessions')
        .insert({
          user_id: userId,
          device_name: deviceName,
          platform: 'web',
          user_agent: ua.slice(0, 250),
        });
    } catch {
      // Best effort
    }
  },

  async getActiveSessions(userId: string) {
    const { data, error } = await (supabase as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          eq: (c: string, v: string) => {
            is: (c: string, v: null) => {
              order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown[]; error: unknown }>;
            };
          };
        };
      };
    })
      .from('user_sessions')
      .select('*')
      .eq('user_id', userId)
      .is('revoked_at', null)
      .order('last_active_at', { ascending: false });

    if (error) throw error;
    return (data || []) as Array<{
      id: string;
      device_name: string;
      platform: string;
      last_active_at: string;
      created_at: string;
    }>;
  },

  async signOutOtherDevices(userId: string) {
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    if (error) throw error;
    await (supabase as unknown as {
      from: (t: string) => {
        update: (v: unknown) => {
          eq: (c: string, v: string) => { is: (c: string, v: null) => Promise<unknown> };
        };
      };
    })
      .from('user_sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('revoked_at', null);
    await this.registerCurrentSession(userId);
  },
};
