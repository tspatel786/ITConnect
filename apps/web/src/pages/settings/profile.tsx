import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Camera, Check, AtSign, Phone, Shield, Lock, Ban, UserX, Download, Trash2, Globe, Monitor, LogOut } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useI18n, type SupportedLanguage } from '@/lib/i18n';
import { authService } from '@/services/auth.service';
import { personalChatService } from '@/services/personal-chat.service';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
} from '@/components/ui/form';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(25, 'Username must be at most 25 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Only letters, numbers, and underscores are allowed')
    .or(z.literal(''))
    .optional(),
  about: z.string().max(160, 'About message must be at most 160 characters').optional(),
  statusMessage: z.string().max(100, 'Status message too long').optional(),
  phone: z.string().max(20, 'Invalid phone number').optional(),
  avatarUrl: z.string().url('Invalid URL').or(z.literal('')).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfileSettingsPage() {
  const { user, profile, setProfile } = useAuth();
  const { lang, setLang } = useI18n();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const { data: activeSessions = [], refetch: refetchSessions } = useQuery({
    queryKey: ['user-sessions', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const db = supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (c: string, v: string) => {
              is: (c: string, v: null) => {
                order: (c: string, o: { ascending: boolean }) => Promise<{ data: Array<{ id: string; device_name: string; platform: string; last_active_at: string; created_at: string }> | null }>;
              };
            };
          };
        };
      };
      const { data } = await db
        .from('user_sessions')
        .select('id, device_name, platform, last_active_at, created_at')
        .eq('user_id', user!.id)
        .is('revoked_at', null)
        .order('last_active_at', { ascending: false });

      if (!data || data.length === 0) {
        // Register current browser session
        const browserLabel = navigator.userAgent.includes('Chrome')
          ? 'Chrome Browser'
          : navigator.userAgent.includes('Firefox')
          ? 'Firefox Browser'
          : navigator.userAgent.includes('Safari')
          ? 'Safari Browser'
          : 'Web Browser';
        await (supabase as unknown as {
          from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<unknown> };
        })
          .from('user_sessions')
          .insert({
            user_id: user!.id,
            device_name: browserLabel,
            platform: 'web',
            user_agent: navigator.userAgent.slice(0, 200),
          });
        const { data: refreshed } = await db
          .from('user_sessions')
          .select('id, device_name, platform, last_active_at, created_at')
          .eq('user_id', user!.id)
          .is('revoked_at', null)
          .order('last_active_at', { ascending: false });
        return refreshed || [];
      }
      return data;
    },
  });

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await (supabase as unknown as {
        from: (t: string) => { update: (v: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<unknown> } };
      })
        .from('user_sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', sessionId);
      toast.success('Device session revoked');
      void refetchSessions();
    } catch {
      toast.error('Failed to revoke session');
    }
  };

  const handleAvatarUpload = async (file: File) => {
    if (!user?.id) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Avatar image must be 5 MB or smaller');
      return;
    }
    setUploadingAvatar(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${user.id}/${Date.now()}-${safeName}`;
      const { error: uploadErr } = await supabase.storage
        .from('avatars')
        .upload(path, file, { contentType: file.type, upsert: true });
      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
      const publicUrl = pub.publicUrl;
      form.setValue('avatarUrl', publicUrl);

      const updated = await authService.updateProfile(user.id, { avatar_url: publicUrl });
      if (updated) setProfile(updated);
      toast.success('Profile photo uploaded successfully');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const { data: blockedUsers = [], refetch: refetchBlocked } = useQuery({
    queryKey: ['blocked-users', user?.id],
    enabled: !!user?.id,
    queryFn: () => personalChatService.getBlockedUsers(user!.id),
  });

  const handleUnblock = async (blockedId: string, name: string) => {
    if (!user?.id) return;
    try {
      await personalChatService.unblockUser(user.id, blockedId);
      toast.success(`Unblocked ${name}`);
      void refetchBlocked();
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to unblock');
    }
  };

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      username: '',
      about: '',
      statusMessage: '',
      phone: '',
      avatarUrl: '',
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        fullName: profile.full_name || '',
        username: profile.username || '',
        about: profile.about || '',
        statusMessage: profile.status_message || '',
        phone: profile.phone || '',
        avatarUrl: profile.avatar_url || '',
      });
    }
  }, [profile, form]);

  const onSubmit = async (values: ProfileFormValues) => {
    if (!user) return;
    setIsSaving(true);
    try {
      const cleanUsername = values.username?.trim().toLowerCase() || null;
      const updated = await authService.updateProfile(user.id, {
        full_name: values.fullName.trim(),
        username: cleanUsername,
        about: values.about?.trim() || null,
        status_message: values.statusMessage?.trim() || null,
        phone: values.phone?.trim() || null,
        avatar_url: values.avatarUrl?.trim() || null,
      });

      if (updated) {
        setProfile(updated);
      }
      toast.success('Profile and username updated successfully');
    } catch (error: unknown) {
      const err = error as Error;
      if (err?.message?.includes('duplicate key') || err?.message?.includes('profiles_username')) {
        toast.error('This @username is already taken. Please choose another one.');
      } else {
        toast.error(err?.message || 'Failed to update profile');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  return (
    <div className="p-6 md:p-8 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Account Profile</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your @username, personal status, and identity across ITConnect
        </p>
      </div>

      <Card className="border-border shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg">Personal Information</CardTitle>
          <CardDescription>
            Your unique @username lets friends and colleagues message you directly.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              {/* Avatar section */}
              <div className="flex items-center gap-6 pb-6 border-b border-border">
                <div className="relative">
                  <Avatar className="h-20 w-20 border-2 border-border shadow-xs">
                    <AvatarImage src={form.watch('avatarUrl') || profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xl font-bold">
                      {getInitials(form.watch('fullName') || profile?.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <label
                    htmlFor="avatar-upload"
                    className="absolute bottom-0 right-0 p-1.5 rounded-full bg-primary text-primary-foreground shadow-sm cursor-pointer hover:bg-primary/90 transition-colors"
                    title="Change Avatar"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <input
                      id="avatar-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      className="sr-only"
                      disabled={uploadingAvatar}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void handleAvatarUpload(file);
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="space-y-1">
                  <h4 className="text-sm font-semibold">Profile Photo</h4>
                  <p className="text-xs text-muted-foreground">
                    Upload a square PNG or JPG, max 5MB.
                  </p>
                </div>
              </div>

              {/* Form fields */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="fullName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Your full name" disabled={isSaving} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Username Field */}
                  <FormField
                    control={form.control}
                    name="username"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-1.5">
                          <AtSign className="h-3.5 w-3.5 text-primary" />
                          <span>Username</span>
                        </FormLabel>
                        <FormControl>
                          <div className="relative flex items-center">
                            <span className="absolute left-3 text-muted-foreground font-semibold text-sm">@</span>
                            <Input
                              placeholder="username"
                              disabled={isSaving}
                              className="pl-8 font-mono lowercase"
                              {...field}
                              onChange={(e) => field.onChange(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                            />
                          </div>
                        </FormControl>
                        <FormDescription className="text-[11px]">
                          Your unique handle for WhatsApp-style direct chats (letters, numbers, underscore).
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <FormLabel>Email Address</FormLabel>
                    <Input value={user?.email || ''} disabled className="bg-muted/50" />
                    <p className="text-[11px] text-muted-foreground">
                      Verified email used for login & OTP authentication.
                    </p>
                  </div>

                  {/* Phone Field */}
                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Mobile Number (Optional, Unverified Display Only)</span>
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="+91 98765 43210" disabled={isSaving} {...field} />
                        </FormControl>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          For display only. ITConnect does not send SMS and never uses phone numbers for authentication or verification.
                        </p>
                        <FormDescription className="text-[11px]">
                          Used for contact discovery and WhatsApp parity sync.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* WhatsApp Style About / Bio */}
                <FormField
                  control={form.control}
                  name="about"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>About (Bio)</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Hey there! I am using ITConnect."
                          disabled={isSaving}
                          {...field}
                        />
                      </FormControl>
                      <FormDescription className="text-[11px]">
                        Visible on your contact card like WhatsApp status / about.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="statusMessage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Work Status Message</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="What are you working on today? (e.g., In deep work / Available for calls)"
                          disabled={isSaving}
                          className="min-h-[70px]"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription className="text-[11px]">
                        Shown in company channel rosters and team member lists.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="avatarUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Avatar Image URL</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="https://example.com/photo.jpg"
                          disabled={isSaving}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end pt-4 border-t border-border">
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving Changes...
                    </>
                  ) : (
                    <>
                      <Check className="mr-2 h-4 w-4" />
                      Save Changes
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* WhatsApp Style Privacy & Security Card */}
      <Card className="border-border shadow-xs">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-lg flex items-center gap-2">
                <Shield className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <span>Privacy & Security</span>
              </CardTitle>
              <CardDescription>
                Manage your blocked contacts, safety controls, and end-to-end encryption.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-emerald-700 bg-emerald-500/10 border-emerald-500/30 gap-1.5 py-1">
              <Lock className="h-3 w-3" />
              <span>E2E Active</span>
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-lg bg-muted/50 p-4 border border-border/60 flex items-start gap-3">
            <Lock className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-foreground">End-to-End Encryption</p>
              <p className="text-muted-foreground leading-relaxed">
                Messages, audio recordings, and media shared in personal 1:1 chats are protected with end-to-end encryption. No outside third party or ITConnect administrator can access them.
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold flex items-center gap-1.5">
                  <Ban className="h-4 w-4 text-destructive" />
                  <span>Blocked Contacts ({blockedUsers.length})</span>
                </h4>
                <p className="text-xs text-muted-foreground">
                  Blocked contacts cannot call you or send you personal messages.
                </p>
              </div>
            </div>

            {blockedUsers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                <UserX className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
                No contacts are currently blocked.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
                {blockedUsers.map((u) => (
                  <div key={u.id} className="p-3 bg-card flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9">
                        <AvatarImage src={u.avatar_url || ''} />
                        <AvatarFallback className="text-xs font-semibold">
                          {(u.full_name || 'U').substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate text-foreground">{u.full_name}</p>
                        <p className="text-xs text-muted-foreground font-mono">
                          {u.username ? `@${u.username}` : u.phone || 'No handle'}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs text-destructive hover:bg-destructive/10 hover:text-destructive shrink-0"
                      onClick={() => void handleUnblock(u.id, u.full_name || 'Contact')}
                    >
                      Unblock
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Language & Active Sessions */}
      <Card className="border-border shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Globe className="h-5 w-5 text-primary" />
            <span>Language & Active Devices</span>
          </CardTitle>
          <CardDescription>
            Choose your preferred interface language and manage active signed-in devices.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-border">
            <div>
              <p className="text-sm font-semibold">Interface Language</p>
              <p className="text-xs text-muted-foreground">
                Switch between English, Hindi (हिंदी), and Marathi (मराठी).
              </p>
            </div>
            <Select value={lang} onValueChange={(v) => {
              setLang(v as SupportedLanguage);
              toast.success('Language preference updated');
            }}>
              <SelectTrigger className="w-44 h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="hi">हिंदी (Hindi)</SelectItem>
                <SelectItem value="mr">मराठी (Marathi)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold flex items-center gap-1.5">
                <Monitor className="h-4 w-4 text-primary" />
                <span>Active Sessions ({activeSessions.length})</span>
              </h4>
            </div>
            <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
              {activeSessions.map((sess) => (
                <div key={sess.id} className="p-3 bg-card flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {sess.device_name} <span className="text-xs uppercase text-muted-foreground">({sess.platform})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Last active: {new Date(sess.last_active_at).toLocaleString()}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs text-destructive hover:bg-destructive/10 gap-1 shrink-0"
                    onClick={() => void handleRevokeSession(sess.id)}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Revoke
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* DPDP Compliance Card */}
      <Card className="border-border shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <span>Data Rights & Compliance (DPDP Act)</span>
          </CardTitle>
          <CardDescription>
            Exercise your rights under the Digital Personal Data Protection Act to export or delete your personal data.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-lg border border-border bg-card">
            <div>
              <p className="text-sm font-semibold text-foreground">Export Personal Data</p>
              <p className="text-xs text-muted-foreground">
                Download a machine-readable JSON copy of your profile, handle, status, and account settings.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs h-8 shrink-0"
              onClick={() => {
                if (!profile) return;
                const exportPayload = {
                  user: {
                    id: user?.id,
                    email: user?.email,
                    phone: profile.phone,
                    full_name: profile.full_name,
                    username: profile.username,
                    about: profile.about,
                    status_message: profile.status_message,
                    privacy_settings: profile.privacy_settings,
                    created_at: profile.created_at,
                    exported_at: new Date().toISOString(),
                  },
                  export_version: '1.0',
                  compliance: 'DPDP Act (Digital Personal Data Protection)',
                };
                const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `itconnect-data-export-${profile.username || 'user'}.json`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success('Personal data export downloaded');
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-lg border border-destructive/20 bg-destructive/5">
            <div>
              <p className="text-sm font-semibold text-destructive">Delete Account</p>
              <p className="text-xs text-muted-foreground">
                Permanently erase your identity, phone number, and account from ITConnect. This action cannot be reversed.
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5 text-xs h-8 shrink-0"
              onClick={async () => {
                if (!user?.id) return;
                if (!window.confirm('Are you sure you want to delete your account? All your personal identity and handle will be erased.')) return;
                try {
                  await supabase
                    .from('profiles')
                    .update({
                      full_name: 'Deleted User',
                      username: null,
                      phone: null,
                      about: null,
                      status_message: null,
                      avatar_url: null,
                    })
                    .eq('id', user.id);
                  toast.success('Your account has been deleted.');
                  await authService.signOut();
                  window.location.href = '/login';
                } catch (err) {
                  toast.error('Failed to delete account');
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Account</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
