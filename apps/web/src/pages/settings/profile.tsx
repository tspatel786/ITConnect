import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Loader2, Camera, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { authService } from '@/services/auth.service';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
  statusMessage: z.string().max(100, 'Status message too long').optional(),
  avatarUrl: z.string().url('Invalid URL').or(z.literal('')).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfileSettingsPage() {
  const { user, profile, setProfile } = useAuth();
  const [isSaving, setIsSaving] = useState(false);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      statusMessage: '',
      avatarUrl: '',
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        fullName: profile.full_name || '',
        statusMessage: profile.status_message || '',
        avatarUrl: profile.avatar_url || '',
      });
    }
  }, [profile, form]);

  const onSubmit = async (values: ProfileFormValues) => {
    if (!user) return;
    setIsSaving(true);
    try {
      const updated = await authService.updateProfile(user.id, {
        full_name: values.fullName,
        status_message: values.statusMessage || null,
        avatar_url: values.avatarUrl || null,
      });

      if (updated) {
        setProfile(updated);
      }
      toast.success('Profile updated successfully');
    } catch (error: unknown) {
      const err = error as Error;
      toast.error(err?.message || 'Failed to update profile');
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
          Manage how your identity and status appear to teammates across workspaces
        </p>
      </div>

      <Card className="border-border shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg">Personal Information</CardTitle>
          <CardDescription>
            Update your public profile photo, full name, and daily status message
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
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const fakeUrl = URL.createObjectURL(file);
                          form.setValue('avatarUrl', fakeUrl);
                          toast.info('Selected local photo (placeholder URL)');
                        }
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
                <FormField
                  control={form.control}
                  name="fullName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full name</FormLabel>
                      <FormControl>
                        <Input placeholder="Your full name" disabled={isSaving} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-2">
                  <FormLabel>Email Address</FormLabel>
                  <Input value={user?.email || ''} disabled className="bg-muted/50" />
                  <p className="text-xs text-muted-foreground">
                    Your email address is managed through your organization administrator.
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="statusMessage"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status Message</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="What are you working on today? (e.g., In deep work / In meetings)"
                          disabled={isSaving}
                          className="min-h-[80px]"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        This appears alongside your name in channel lists and chat headers.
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
                      <FormDescription>
                        Optional direct link to an image host.
                      </FormDescription>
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
    </div>
  );
}
