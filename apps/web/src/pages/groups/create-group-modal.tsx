import React, { useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Users, Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { dmService } from '@/services/dm.service';
import { groupService } from '@/services/group.service';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

interface CreateGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateGroupModal({ open, onOpenChange }: CreateGroupModalProps) {
  const { workspaceId: paramWsId } = useParams<{ workspaceId: string }>();
  const { currentWorkspace, workspaces } = useWorkspace();
  const workspaceId =
    (paramWsId && paramWsId !== 'default' ? paramWsId : currentWorkspace?.id) ||
    workspaces[0]?.id ||
    '';
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const { data: members = [] } = useQuery({
    queryKey: ['workspace-members-picker', workspaceId],
    enabled: open && !!workspaceId && workspaceId !== 'default',
    queryFn: () => dmService.getWorkspaceMembers(workspaceId),
  });

  const otherMembers = useMemo(
    () =>
      members
        .filter((m) => m.user_id !== user?.id)
        .filter((m) =>
          !search.trim()
            ? true
            : (m.profile?.full_name || '').toLowerCase().includes(search.toLowerCase())
        ),
    [members, user?.id, search]
  );

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !user || name.trim().length < 2) return;
    setCreating(true);
    try {
      const group = await groupService.createGroup({
        workspaceId,
        creatorId: user.id,
        name: name.trim(),
        description: description.trim() || undefined,
        memberIds: selectedIds,
      });
      toast.success(`Group "${group.name}" created`);
      void queryClient.invalidateQueries({ queryKey: ['workspace-groups', workspaceId] });
      setName('');
      setDescription('');
      setSelectedIds([]);
      setSearch('');
      onOpenChange(false);
      navigate(`/w/${workspaceId}/groups/${group.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create group');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Create Group
          </DialogTitle>
          <DialogDescription>
            Create a private group space for a team, project, or squad.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="grp-name">Group name</Label>
            <Input
              id="grp-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Core Engineering, Design Ops"
              required
              minLength={2}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="grp-desc">Description (optional)</Label>
            <Textarea
              id="grp-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this group for?"
            />
          </div>

          <div className="space-y-2">
            <Label>Add members ({selectedIds.length} selected)</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search teammates..."
                className="pl-8 h-8 text-xs"
              />
            </div>
            <ScrollArea className="h-44 rounded-md border border-border p-1">
              {otherMembers.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  No teammates found
                </p>
              ) : (
                otherMembers.map((m) => {
                  const selected = selectedIds.includes(m.user_id);
                  const fullName = m.profile?.full_name || 'Member';
                  return (
                    <button
                      key={m.user_id}
                      type="button"
                      onClick={() => toggleMember(m.user_id)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                        selected ? 'bg-primary/10 text-primary' : 'hover:bg-muted'
                      )}
                    >
                      <Avatar className="h-7 w-7">
                        <AvatarImage src={m.profile?.avatar_url || ''} />
                        <AvatarFallback className="text-[10px]">
                          {fullName.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="flex-1 truncate font-medium">{fullName}</span>
                      {selected && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })
              )}
            </ScrollArea>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating || name.trim().length < 2}>
              {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Group
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
