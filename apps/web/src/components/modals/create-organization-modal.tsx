import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Loader2, Sparkles } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { organizationService } from '@/services/organization.service';
import { workspaceService } from '@/services/workspace.service';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspaceStore } from '@/stores/workspace-store';

interface CreateOrganizationModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (orgId: string, workspaceId: string) => void;
}

export function CreateOrganizationModal({
  open,
  onClose,
  onCreated,
}: CreateOrganizationModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { fetchOrganizations, fetchWorkspaces, switchOrg, switchWorkspace } = useWorkspaceStore();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [autoSlug, setAutoSlug] = useState(true);

  const handleNameChange = (val: string) => {
    setName(val);
    if (autoSlug) {
      setSlug(
        val
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('You must be signed in to create an organization');
      return;
    }
    if (!name.trim()) {
      toast.error('Please enter an organization name');
      return;
    }
    if (!slug.trim()) {
      toast.error('Please enter a valid URL slug');
      return;
    }

    setLoading(true);
    try {
      // 1. Create Organization
      const org = await organizationService.createOrganization({
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() || null,
        logoUrl: logoUrl.trim() || null,
        userId: user.id,
      });

      // 2. Create default workspace
      const workspace = await workspaceService.createWorkspace({
        orgId: org.id,
        name: 'General',
        slug: 'general',
        description: 'Default general workspace',
        userId: user.id,
        isDefault: true,
      });

      toast.success(`Organization "${org.name}" created successfully!`);
      await fetchOrganizations(user.id);
      switchOrg(org);
      const wsList = await fetchWorkspaces(org.id);
      const activeWs = wsList.find((w) => w.id === workspace.id) || workspace;
      switchWorkspace(activeWs);

      try {
        await supabase
          .from('profiles')
          .update({ account_mode: 'company' })
          .eq('id', user.id);
      } catch {
        // non-blocking
      }

      onClose();
      if (onCreated) {
        onCreated(org.id, activeWs.id);
      } else {
        navigate(`/w/${activeWs.id}`);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create organization';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>Create Organization</DialogTitle>
              <DialogDescription>
                Set up a new organization for your company or team.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="org-name">Organization Name</Label>
            <Input
              id="org-name"
              placeholder="e.g. Acme Corp"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="org-slug">Workspace URL Slug</Label>
              <span className="text-xs text-muted-foreground">Unique identifier</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground select-none">itconnect.app/</span>
              <Input
                id="org-slug"
                placeholder="acme-corp"
                value={slug}
                onChange={(e) => {
                  setAutoSlug(false);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="org-desc">Description (Optional)</Label>
            <Textarea
              id="org-desc"
              placeholder="What does your organization do?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="org-logo">Logo URL (Optional)</Label>
            <Input
              id="org-logo"
              type="url"
              placeholder="https://example.com/logo.png"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Create Organization
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
