import React, { useState } from 'react';
import { Mail, Loader2, Copy, Check, UserPlus, AlertCircle, MessageCircle, ExternalLink } from 'lucide-react';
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
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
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
      const link = invitation.invitationLink || `${origin}/invite/${invitation.token}`;
      setInviteLink(link);
      setEmailSent(Boolean(invitation.emailSent));
      setWarningMsg(invitation.warning || null);

      if (invitation.emailSent) {
        toast.success(`Invitation email sent directly to ${email}!`);
      } else {
        toast.info(`Invitation link created for ${email}. Please share the link manually.`);
      }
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

  const handleWhatsAppShare = () => {
    if (!inviteLink) return;
    const text = `Join ${orgName} on ITConnect:\n${inviteLink}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleEmailClientShare = () => {
    if (!inviteLink) return;
    const subject = `Invitation to join ${orgName} on ITConnect`;
    const body = `Hi,\n\nYou have been invited to join ${orgName} on ITConnect.\n\nClick the link below to accept your invitation:\n${inviteLink}\n\nThis invitation link expires in 7 days.`;
    window.open(`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
  };

  const handleReset = () => {
    setEmail('');
    setInviteLink(null);
    setEmailSent(null);
    setWarningMsg(null);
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
            {emailSent ? (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-sm">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <Check className="h-4 w-4" /> Invitation email sent to {email}!
                </p>
                <p className="text-muted-foreground text-xs mt-1">
                  The recipient received an email with their invite. You can also copy the direct link below.
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm space-y-1">
                <p className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  Invitation link created (Email not dispatched)
                </p>
                <p className="text-xs text-muted-foreground">
                  {warningMsg || 'RESEND_API_KEY is not configured in Supabase Secrets, so automated email was skipped.'}
                </p>
                <p className="text-xs text-foreground font-medium pt-1">
                  Share this link directly with <strong>{email}</strong>:
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Invitation Link</Label>
              <div className="flex items-center gap-2">
                <Input value={inviteLink} readOnly className="text-xs font-mono select-all flex-1" />
                <Button variant="outline" size="icon" onClick={handleCopyLink} title="Copy link">
                  {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {/* Quick Share Options */}
            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                onClick={handleWhatsAppShare}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Share on WhatsApp
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 gap-1.5 text-xs text-blue-700 dark:text-blue-400 border-blue-500/30 hover:bg-blue-500/10"
                onClick={handleEmailClientShare}
              >
                <Mail className="h-3.5 w-3.5" />
                Open Email App
              </Button>
            </div>

            <DialogFooter className="pt-2">
              <Button onClick={handleReset} className="w-full">Done</Button>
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
