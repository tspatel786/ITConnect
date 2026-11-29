import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, Hash, MessageSquare, Users, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useWorkspaceChannels, useWorkspaceDMs, useWorkspaceGroups } from '@/hooks/use-workspace-data';
import { useAuth } from '@/hooks/use-auth';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

interface GlobalSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GlobalSearchDialog({ open, onOpenChange }: GlobalSearchDialogProps) {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  // Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const { data: channels = [] } = useWorkspaceChannels(workspaceId);
  const { data: dms = [] } = useWorkspaceDMs(workspaceId, user?.id);
  const { data: groups = [] } = useWorkspaceGroups(workspaceId, user?.id);

  const channelIds = channels.map((c) => c.id);
  const dmIds = dms.map((d) => d.id);
  const groupIds = groups.map((g) => g.id);

  const { data: messageHits = [], isFetching } = useQuery({
    queryKey: ['global-search-messages', workspaceId, query],
    enabled: open && query.trim().length >= 2 && (channelIds.length > 0 || dmIds.length > 0 || groupIds.length > 0),
    queryFn: async () => {
      const filters: string[] = [];
      if (channelIds.length) filters.push(`channel_id.in.(${channelIds.join(',')})`);
      if (dmIds.length) filters.push(`conversation_id.in.(${dmIds.join(',')})`);
      if (groupIds.length) filters.push(`group_id.in.(${groupIds.join(',')})`);

      const { data, error } = await supabase
        .from('messages')
        .select('id, content, channel_id, conversation_id, group_id, created_at')
        .or(filters.join(','))
        .ilike('content', `%${query.trim()}%`)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
        .limit(15);

      if (error) throw error;
      return data || [];
    },
  });

  const q = query.trim().toLowerCase();
  const matchedChannels = channels.filter((c) => !q || c.name.toLowerCase().includes(q));
  const matchedDms = dms.filter((d) => !q || d.display_name.toLowerCase().includes(q));
  const matchedGroups = groups.filter((g) => !q || g.name.toLowerCase().includes(q));

  const go = (path: string) => {
    onOpenChange(false);
    setQuery('');
    navigate(path);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>Search workspace</DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search channels, people, groups, or messages..."
            className="border-0 shadow-none focus-visible:ring-0 h-8 text-sm px-0"
            autoFocus
          />
          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>

        <ScrollArea className="max-h-96 p-2">
          <div className="space-y-3">
            {matchedChannels.length > 0 && (
              <div>
                <p className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                  Channels
                </p>
                {matchedChannels.slice(0, 6).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => go(`/w/${workspaceId}/channels/${ch.id}`)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="truncate font-medium">{ch.name}</span>
                  </button>
                ))}
              </div>
            )}

            {matchedDms.length > 0 && (
              <div>
                <p className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                  Direct Messages
                </p>
                {matchedDms.slice(0, 6).map((dm) => (
                  <button
                    key={dm.id}
                    type="button"
                    onClick={() => go(`/w/${workspaceId}/messages/${dm.id}`)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="truncate font-medium">{dm.display_name}</span>
                  </button>
                ))}
              </div>
            )}

            {matchedGroups.length > 0 && (
              <div>
                <p className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                  Groups
                </p>
                {matchedGroups.slice(0, 6).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => go(`/w/${workspaceId}/groups/${g.id}`)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent text-left"
                  >
                    <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="truncate font-medium">{g.name}</span>
                  </button>
                ))}
              </div>
            )}

            {messageHits.length > 0 && (
              <div>
                <p className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                  Messages
                </p>
                {messageHits.map((m) => {
                  const target = m.channel_id
                    ? `/w/${workspaceId}/channels/${m.channel_id}`
                    : m.conversation_id
                    ? `/w/${workspaceId}/messages/${m.conversation_id}`
                    : `/w/${workspaceId}/groups/${m.group_id}`;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => go(target)}
                      className="flex w-full flex-col rounded-md px-2.5 py-2 text-left hover:bg-accent"
                    >
                      <span className="text-sm truncate">{m.content}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(m.created_at).toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {matchedChannels.length === 0 &&
              matchedDms.length === 0 &&
              matchedGroups.length === 0 &&
              messageHits.length === 0 && (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No matching results found.
                </p>
              )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
