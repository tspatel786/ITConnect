import { useState } from 'react';
import { Link, Outlet, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  MessageCircle,
  MessageCirclePlus,
  Building2,
  LogOut,
  Search,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { usePresenceHeartbeat } from '@/hooks/use-presence';
import { authService } from '@/services/auth.service';
import { personalChatService } from '@/services/personal-chat.service';
import { NewPersonalChatModal } from './new-personal-chat-modal';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

export function PersonalShell() {
  const { chatId } = useParams<{ chatId?: string }>();
  const { user, profile } = useAuth();
  const { workspaces } = useWorkspace();
  const navigate = useNavigate();

  usePresenceHeartbeat();

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [search, setSearch] = useState('');

  const { data: chats = [], isLoading } = useQuery({
    queryKey: ['personal-chats', user?.id],
    enabled: !!user?.id,
    queryFn: () => personalChatService.getMyPersonalChats(user!.id),
    refetchInterval: 15_000,
  });

  const filteredChats = chats.filter((c) => {
    const label = c.is_group ? c.name || 'Group' : c.other_user?.full_name || '';
    return !search.trim() || label.toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Left Personal Sidebar */}
      <aside className={cn('w-full md:w-80 border-r border-border bg-card flex flex-col shrink-0', chatId && 'hidden md:flex')}>
        <div className="p-3 border-b border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar className="h-9 w-9">
              <AvatarImage src={profile?.avatar_url || ''} />
              <AvatarFallback className="text-xs">
                {(profile?.full_name || user?.email || 'U').substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{profile?.full_name || 'Personal'}</p>
              <p className="text-[11px] text-emerald-600">Personal Mode</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title="New Personal Chat"
              onClick={() => setNewChatOpen(true)}
            >
              <MessageCirclePlus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title="Company Workspaces"
              onClick={() =>
                navigate(workspaces[0] ? `/w/${workspaces[0].id}` : '/onboarding')
              }
            >
              <Building2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="p-2.5 border-b border-border">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search personal chats..."
              className="pl-8 h-8 text-xs"
            />
          </div>
        </div>

        <ScrollArea className="flex-1 p-2">
          {isLoading ? (
            <p className="text-xs text-muted-foreground text-center py-8">Loading chats...</p>
          ) : filteredChats.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-3">
              <MessageCircle className="h-8 w-8 text-muted-foreground mx-auto" />
              <p className="text-xs text-muted-foreground">
                No personal chats yet. Add someone by phone number or @username!
              </p>
              <Button size="sm" onClick={() => setNewChatOpen(true)}>
                Start a Chat
              </Button>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredChats.map((c) => {
                const name = c.is_group ? c.name || 'Group' : c.other_user?.full_name || 'Chat';
                const active = chatId === c.id;
                return (
                  <Link
                    key={c.id}
                    to={`/personal/${c.id}`}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors',
                      active ? 'bg-accent font-medium' : 'hover:bg-accent/50'
                    )}
                  >
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarImage src={c.other_user?.avatar_url || ''} />
                      <AvatarFallback className="text-xs">
                        {name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm truncate">{name}</span>
                        {c.unread_count > 0 && (
                          <Badge className="h-4 px-1.5 text-[10px]">{c.unread_count}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {c.last_message?.content || 'No messages yet'}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </ScrollArea>

        <div className="p-2.5 border-t border-border flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="text-xs gap-1.5"
            onClick={() => navigate(workspaces[0] ? `/w/${workspaces[0].id}` : '/onboarding')}
          >
            <Building2 className="h-3.5 w-3.5" />
            Switch to Company
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            onClick={async () => {
              await authService.signOut();
              navigate('/login');
            }}
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </aside>

      {/* Main chat pane */}
      <main className={cn('flex-1 flex flex-col overflow-hidden', !chatId && 'hidden md:flex')}>
        {chatId ? (
          <Outlet />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4">
              <MessageCircle className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-bold">Personal Chats</h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              Message anyone by phone number or @username — completely separate from your company workspaces.
            </p>
            <Button className="mt-5 gap-2" onClick={() => setNewChatOpen(true)}>
              <MessageCirclePlus className="h-4 w-4" />
              New Personal Chat
            </Button>
          </div>
        )}
      </main>

      <NewPersonalChatModal open={newChatOpen} onOpenChange={setNewChatOpen} />
    </div>
  );
}
