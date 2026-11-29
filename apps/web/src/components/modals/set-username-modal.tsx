import React, { useState } from 'react';
import { AtSign, Check, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { authService } from '@/services/auth.service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

interface SetUsernameModalProps {
  open: boolean;
  onClose: () => void;
}

export function SetUsernameModal({ open, onClose }: SetUsernameModalProps) {
  const { user, profile, setProfile } = useAuth();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!clean || clean.length < 3) {
      toast.error('Username must be at least 3 characters (letters, numbers, underscore).');
      return;
    }
    if (!user) return;

    setLoading(true);
    try {
      // Check if already taken
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', clean)
        .neq('id', user.id)
        .maybeSingle();

      if (existing) {
        toast.error(`@${clean} is already taken. Please choose another username.`);
        setLoading(false);
        return;
      }

      const updated = await authService.updateProfile(user.id, {
        username: clean,
      });

      if (updated) {
        setProfile(updated);
      }

      toast.success(`Welcome @${clean}! Your username is set.`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save username.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-center sm:text-left">
          <div className="h-10 w-10 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-2 mx-auto sm:mx-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <DialogTitle className="text-xl font-bold">Choose your @username</DialogTitle>
          <DialogDescription className="text-xs">
            Just like WhatsApp and Telegram, choose a unique handle so people can search and message you directly.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="modal-username" className="text-xs font-medium">
              Your Unique Username
            </Label>
            <div className="relative flex items-center">
              <span className="absolute left-3 text-muted-foreground font-semibold text-sm">@</span>
              <Input
                id="modal-username"
                placeholder="yourname"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                maxLength={25}
                autoFocus
                required
                disabled={loading}
                className="pl-8 font-mono text-base font-semibold"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              3 to 25 characters. Letters, numbers, and underscores only.
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={loading}>
              Skip for now
            </Button>
            <Button type="submit" disabled={loading || username.length < 3} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Claim @{username || 'username'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
