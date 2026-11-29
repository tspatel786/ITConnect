import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Search, Users, User, X } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { dmService } from '@/services/dm.service';

function getInitials(name?: string | null) {
  if (!name) return 'U';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);
}

function isOnline(presence: { status: string; last_seen_at: string } | null | undefined) {
  if (!presence) return false;
  if (presence.status === 'offline') return false;
  const diff = Date.now() - new Date(presence.last_seen_at).getTime();
  return diff < 75_000;
}

type WorkspaceMember = {
  user_id: string;
  profile: { id: string; full_name: string; avatar_url: string | null; status: string; status_message: string | null } | null;
  presence: { status: string; last_seen_at: string } | null;
};

interface NewDmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NewDmModal({ open, onOpenChange }: NewDmModalProps) {
  const { workspaceId: paramWsId } = useParams<{ workspaceId: string }>();
  const { currentWorkspace, workspaces } = useWorkspace();
  const workspaceId =
    (paramWsId && paramWsId !== 'default' ? paramWsId : currentWorkspace?.id) ||
    workspaces[0]?.id ||
    '';
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<'direct' | 'group'>('direct');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<WorkspaceMember[]>([]);
  const [groupName, setGroupName] = useState('');
  const [creating, setCreating] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setMode('direct');
      setSearch('');
      setSelected([]);
      setGroupName('');
    }
  }, [open]);

  const { data: allMembers = [], isLoading } = useQuery({
    queryKey: ['workspace-members', workspaceId],
    queryFn: () => dmService.getWorkspaceMembers(workspaceId),
    enabled: !!workspaceId && workspaceId !== 'default' && open,
  });

  const otherMembers = (allMembers as WorkspaceMember[]).filter((m) => m.user_id !== user?.id);

  const filtered = otherMembers.filter((m) => {
    if (!search) return true;
    return m.profile?.full_name?.toLowerCase().includes(search.toLowerCase());
  });

  const isSelected = (m: WorkspaceMember) =>
    selected.some((s) => s.user_id === m.user_id);

  const toggleSelect = (m: WorkspaceMember) => {
    if (mode === 'direct') {
      setSelected([m]);
    } else {
      if (isSelected(m)) {
        setSelected(selected.filter((s) => s.user_id !== m.user_id));
      } else {
        setSelected([...selected, m]);
      }
    }
  };

  const handleCreate = async () => {
    if (!workspaceId || !user?.id) return;
    if (selected.length === 0) {
      toast.error('Select at least one person');
      return;
    }
    if (mode === 'group' && !groupName.trim()) {
      toast.error('Enter a group name');
      return;
    }

    setCreating(true);
    try {
      let conversationId: string;
      if (mode === 'direct') {
        conversationId = await dmService.startDirectConversation(
          workspaceId,
          user.id,
          selected[0].user_id
        );
      } else {
        const memberIds = [user.id, ...selected.map((m) => m.user_id)];
        conversationId = await dmService.createGroupDM(
          workspaceId,
          groupName.trim(),
          memberIds
        );
      }
      queryClient.invalidateQueries({ queryKey: ['workspace-dms', workspaceId] });
      onOpenChange(false);
      navigate(`/w/${workspaceId}/messages/${conversationId}`);
    } catch {
      toast.error('Failed to create conversation');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Message</DialogTitle>
        </DialogHeader>

        {/* Mode toggle */}
        <div className="flex gap-1 p-1 bg-muted rounded-lg">
          <button
            className={cn(
              'flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
              mode === 'direct'
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
            onClick={() => { setMode('direct'); setSelected([]); }}
          >
            <User className="h-3.5 w-3.5" />
            Direct Message
          </button>
          <button
            className={cn(
              'flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
              mode === 'group'
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
            onClick={() => { setMode('group'); setSelected([]); }}
          >
            <Users className="h-3.5 w-3.5" />
            Group Message
          </button>
        </div>

        {/* Group name input (group mode only) */}
        {mode === 'group' && (
          <Input
            placeholder="Group name..."
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            className="text-sm"
          />
        )}

        {/* Selected chips */}
        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selected.map((m) => (
              <Badge
                key={m.user_id}
                variant="secondary"
                className="gap-1 pl-1 pr-0.5 py-0.5 text-xs"
              >
                <Avatar className="h-4 w-4">
                  <AvatarImage src={m.profile?.avatar_url || ''} />
                  <AvatarFallback className="text-[8px]">{getInitials(m.profile?.full_name)}</AvatarFallback>
                </Avatar>
                {m.profile?.full_name}
                <button
                  onClick={() => toggleSelect(m)}
                  className="ml-0.5 hover:bg-muted-foreground/20 rounded"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search people..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-sm"
          />
        </div>

        {/* Member list */}
        <ScrollArea className="max-h-56">
          {isLoading ? (
            <div className="text-center py-8 text-sm text-muted-foreground">Loading...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">No members found</div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((m) => {
                const online = isOnline(m.presence);
                const sel = isSelected(m);
                return (
                  <button
                    key={m.user_id}
                    className={cn(
                      'w-full flex items-center gap-3 px-2 py-2 rounded-md text-left transition-colors',
                      sel ? 'bg-primary/10' : 'hover:bg-muted'
                    )}
                    onClick={() => toggleSelect(m)}
                  >
                    <div className="relative shrink-0">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={m.profile?.avatar_url || ''} />
                        <AvatarFallback className="text-xs">{getInitials(m.profile?.full_name)}</AvatarFallback>
                      </Avatar>
                      <span
                        className={cn(
                          'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background',
                          online ? 'bg-emerald-500' : 'bg-slate-400'
                        )}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{m.profile?.full_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {online ? 'Online' : 'Offline'}
                      </div>
                    </div>
                    {sel && (
                      <div className="h-4 w-4 rounded-full bg-primary flex items-center justify-center shrink-0">
                        <svg className="h-2.5 w-2.5 text-primary-foreground" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>

        <Separator />

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} size="sm">
            Cancel
          </Button>
          <Button
            onClick={handleCreate}
            disabled={selected.length === 0 || creating || (mode === 'group' && !groupName.trim())}
            size="sm"
          >
            {creating ? 'Creating...' : mode === 'group' ? 'Create Group' : 'Open DM'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
