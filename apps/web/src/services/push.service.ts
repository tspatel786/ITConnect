import { supabase } from '@/lib/supabase';

export const pushService = {
  async registerDeviceToken(
    userId: string,
    token: string,
    platform: 'web' | 'android' | 'ios' = 'web',
    deviceName = 'Web Browser'
  ) {
    const { error } = await (supabase as unknown as {
      from: (t: string) => { upsert: (v: unknown, o: unknown) => Promise<{ error: unknown }> };
    })
      .from('device_tokens')
      .upsert(
        {
          user_id: userId,
          token,
          platform,
          device_name: deviceName,
          is_active: true,
          last_used_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,token' }
      );
    if (error) throw error;
  },

  async sendPush(params: {
    userId: string;
    title: string;
    body: string;
    data?: Record<string, string>;
  }) {
    try {
      await supabase.functions.invoke('send-push', {
        body: {
          user_id: params.userId,
          title: params.title,
          body: params.body,
          data: params.data ?? {},
        },
      });
    } catch {
      // Non-fatal if push service isn't configured with FCM_SERVER_KEY yet
    }
  },
};
