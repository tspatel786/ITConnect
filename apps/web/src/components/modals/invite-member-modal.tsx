import React, { useState } from 'react';
import { Mail, Loader2, Copy, Check, UserPlus } from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { invitationService } from '@/services/invitation.service';
import { useAuth } from '@/hooks/use-auth';
import type { Workspace } from '@/types';

interface InviteMemberModalProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  orgName?: string;
  workspaces?: Workspace[];
  currentWorkspaceId?: string;
  onInvited?: () => void;
}

export function InviteMemberModal({
  open,
  onClose,
  orgId,
  orgName = 'Organization',
  workspaces = [],
  currentWorkspaceId,
  onInvited,
}: InviteMemberModalProps) {
  const { user } = useAuth();
  const [email, setEmail] = useState('');
  const [orgRole, setOrgRole] = useState<'member' | 'admin'>('member');
  const [workspaceId, setWorkspaceId] = useState<string>(
    currentWorkspaceId && currentWorkspaceId !== 'default' ? currentWorkspaceId : ''
  );
  const [loading, setLoading] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!email.trim() || !email.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    setLoading(true);
    try {
      const validWsId = workspaceId && workspaceId !== 'default' && workspaceId !== 'none' ? workspaceId : null;
      const invitation = await invitationService.createInvitation({
        orgId,
        workspaceId: validWsId,
        email: email.trim(),
        role: orgRole,
        invitedBy: user.id,
      });

      const origin = window.location.origin;
      const link = `${origin}/invite/${invitation.token}`;
      setInviteLink(link);
      toast.success(`Invitation created for ${email}`);
      if (onInvited) onInvited();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send invitation';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (!inviteLink) return;
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    toast.success('Invitation link copied to clipboard!');
    setTimeout(() => setCopied(false), 2500);
  };

  const handleReset = () => {
    setEmail('');
    setInviteLink(null);
    setCopied(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !val && handleReset()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>Invite to {orgName}</DialogTitle>
              <DialogDescription>
                Send an invitation to join your organization and workspaces.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {inviteLink ? (
          <div className="space-y-4 py-3">
            <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-sm">
              <p className="font-semibold text-green-700 dark:text-green-400">
                Invitation link generated!
              </p>
              <p className="text-muted-foreground text-xs mt-1">
                Share this link directly with {email} so they can join immediately.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Invitation Link</Label>
              <div className="flex items-center gap-2">
                <Input value={inviteLink} readOnly className="text-xs font-mono select-all" />
                <Button variant="outline" size="icon" onClick={handleCopyLink} title="Copy link">
                  {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button onClick={handleReset}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email Address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Organization Role</Label>
              <Select
                value={orgRole}
                onValueChange={(val) => setOrgRole(val as 'member' | 'admin')}
              >
                <SelectTrigger id="invite-role">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member — Standard access</SelectItem>
                  <SelectItem value="admin">Admin — Can manage settings & members</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {workspaces.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="invite-workspace">Assign to Workspace (Optional)</Label>
                <Select
                  value={workspaceId}
                  onValueChange={(val) => setWorkspaceId(val)}
                >
                  <SelectTrigger id="invite-workspace">
                    <SelectValue placeholder="Choose a workspace" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No specific workspace</SelectItem>
                    {workspaces.map((ws) => (
                      <SelectItem key={ws.id} value={ws.id}>
                        {ws.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={handleReset} disabled={loading}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading} className="gap-2">
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Link...
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    Send / Generate Invite
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
