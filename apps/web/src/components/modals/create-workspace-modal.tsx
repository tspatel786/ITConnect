import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Loader2 } from 'lucide-react';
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
import { workspaceService } from '@/services/workspace.service';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspaceStore } from '@/stores/workspace-store';

interface CreateWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  onCreated?: (workspaceId: string) => void;
}

export function CreateWorkspaceModal({
  open,
  onClose,
  orgId,
  onCreated,
}: CreateWorkspaceModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { fetchWorkspaces, switchWorkspace } = useWorkspaceStore();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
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
      toast.error('You must be signed in to create a workspace');
      return;
    }
    if (!name.trim()) {
      toast.error('Please enter a workspace name');
      return;
    }
    if (!slug.trim()) {
      toast.error('Please enter a workspace slug');
      return;
    }

    setLoading(true);
    try {
      const workspace = await workspaceService.createWorkspace({
        orgId,
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() || null,
        userId: user.id,
      });

      toast.success(`Workspace "${workspace.name}" created!`);
      await fetchWorkspaces(orgId);
      switchWorkspace(workspace);

      onClose();
      if (onCreated) {
        onCreated(workspace.id);
      } else {
        navigate(`/w/${workspace.id}`);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create workspace';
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
              <LayoutGrid className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>Create Workspace</DialogTitle>
              <DialogDescription>
                Workspaces allow distinct departments or projects to collaborate independently.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="ws-name">Workspace Name</Label>
            <Input
              id="ws-name"
              placeholder="e.g. Engineering, Sales, Marketing"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ws-slug">Workspace Identifier / Slug</Label>
            <Input
              id="ws-slug"
              placeholder="engineering"
              value={slug}
              onChange={(e) => {
                setAutoSlug(false);
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
              }}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ws-desc">Description (Optional)</Label>
            <Textarea
              id="ws-desc"
              placeholder="What is this workspace dedicated to?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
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
                'Create Workspace'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
