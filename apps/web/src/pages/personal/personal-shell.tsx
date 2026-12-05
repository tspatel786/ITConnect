import React, { useState, useEffect } from 'react';
import { Link, Outlet, useNavigate, useParams, useOutletContext } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import {
  MessageCircle,
  MessageCirclePlus,
  Building2,
  LogOut,
  Search,
  AtSign,
  Sparkles,
  Pin,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { usePresenceHeartbeat } from '@/hooks/use-presence';
import { authService } from '@/services/auth.service';
import { personalChatService } from '@/services/personal-chat.service';
import { NewPersonalChatModal } from './new-personal-chat-modal';
import { SetUsernameModal } from '@/components/modals/set-username-modal';
import { IncomingCallListener } from '@/components/chat/incoming-call-listener';
import { StoriesStrip } from '@/components/chat/stories-strip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

export interface PersonalShellOutletContext {
  openNewChat: () => void;
  openSetUsername: () => void;
}

export function PersonalPlaceholder() {
  const { profile } = useAuth();
  const context = useOutletContext<PersonalShellOutletContext | undefined>();
  const [modalOpen, setModalOpen] = useState(false);
  const [usernameOpen, setUsernameOpen] = useState(false);

  const handleStart = context?.openNewChat || (() => setModalOpen(true));
  const handleSetUser = context?.openSetUsername || (() => setUsernameOpen(true));

  return (
    <>
      <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-muted/20 h-full">
        <div className="h-16 w-16 rounded-3xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-4 shadow-xs">
          <MessageCircle className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">ITConnect WhatsApp-Style Chats</h2>
        <p className="text-sm text-muted-foreground mt-1.5 max-w-sm">
          Connect with any colleague, friend or client by @username with real-time delivery and read ticks.
        </p>
        <div className="flex items-center gap-3 mt-6">
          <Button className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2" onClick={handleStart}>
            <MessageCirclePlus className="h-4 w-4" />
            Find by @username
          </Button>
          {!profile?.username && (
            <Button variant="outline" onClick={handleSetUser}>
              Set your @username
            </Button>
          )}
        </div>
      </div>
      {!context && (
        <>
          <NewPersonalChatModal open={modalOpen} onOpenChange={setModalOpen} />
          <SetUsernameModal open={usernameOpen} onClose={() => setUsernameOpen(false)} />
        </>
      )}
    </>
  );
}

export function PersonalShell() {
  const { chatId } = useParams<{ chatId?: string }>();
  const { user, profile } = useAuth();
  const { workspaces } = useWorkspace();
  const navigate = useNavigate();

  usePresenceHeartbeat();

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [setUsernameOpen, setSetUsernameOpen] = useState(false);
  const [search, setSearch] = useState('');

  const queryClient = useQueryClient();

  const handleSwitchToCompany = async () => {
    if (workspaces && workspaces[0]) {
      navigate(`/w/${workspaces[0].id}`);
      return;
    }
    try {
      if (user?.id) {
        const { fetchOrganizations, fetchWorkspaces } = useWorkspaceStore.getState();
        const orgs = await fetchOrganizations(user.id);
        if (orgs.length > 0) {
          const ws = await fetchWorkspaces(orgs[0].id);
          if (ws.length > 0) {
            navigate(`/w/${ws[0].id}`);
            return;
          }
        }
      }
    } catch {
      // fallback
    }
    navigate('/onboarding');
  };

  // Prompt username if user hasn't set one yet
  useEffect(() => {
    if (profile && !profile.username) {
      const timer = setTimeout(() => setSetUsernameOpen(true), 1200);
      return () => clearTimeout(timer);
    }
  }, [profile]);

  // Realtime debounced cache invalidation (~120ms, ported from HRMSWeb)
  useEffect(() => {
    if (!user?.id) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const triggerDebouncedRefetch = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
      }, 120);
    };

    const channel = supabase
      .channel(`personal-shell-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'personal_chat_members', filter: `user_id=eq.${user.id}` },
        triggerDebouncedRefetch
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          if ((payload.new as { personal_chat_id?: string })?.personal_chat_id) {
            triggerDebouncedRefetch();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'personal_chats' },
        triggerDebouncedRefetch
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);

  const { data: chats = [], isLoading } = useQuery({
    queryKey: ['personal-chats', user?.id],
    enabled: !!user?.id,
    queryFn: () => personalChatService.getMyPersonalChats(user!.id),
    refetchInterval: 15_000,
  });

  const filteredChats = (chats || []).filter((c) => {
    if (!c) return false;
    const label = c.is_group ? c.name || 'Group' : c.other_user?.full_name || '';
    const username = c.other_user?.username || '';
    const q = search.toLowerCase();
    return !search.trim() || label.toLowerCase().includes(q) || username.toLowerCase().includes(q);
  });

  return (
    <div className="flex h-[100dvh] max-h-[100dvh] overflow-hidden bg-background">
      {/* Left Personal Sidebar (WhatsApp Style) */}
      <aside className={cn('w-full md:w-80 border-r border-border bg-card flex flex-col shrink-0 h-full max-h-full overflow-hidden', chatId && 'hidden md:flex')}>
        <div className="p-3 border-b border-border flex items-center justify-between gap-2 shrink-0 sticky top-0 z-20 bg-card">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar className="h-9 w-9">
              <AvatarImage src={profile?.avatar_url || ''} />
              <AvatarFallback className="text-xs">
                {(profile?.full_name || user?.email || 'U').substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{profile?.full_name || 'Personal'}</p>
              {profile?.username ? (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono font-medium truncate">
                  @{profile.username}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setSetUsernameOpen(true)}
                  className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  Set @username
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10"
              title="New Chat by @username"
              onClick={() => setNewChatOpen(true)}
            >
              <MessageCirclePlus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title="Company Workspaces"
              onClick={() => void handleSwitchToCompany()}
            >
              <Building2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="p-2.5 border-b border-border shrink-0 sticky top-[57px] z-10 bg-card">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or @username..."
              className="pl-8 h-8 text-xs"
            />
          </div>
        </div>

        {/* 24-Hour Status / Stories Strip */}
        <StoriesStrip />

        {/* Chat List (WhatsApp Style) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2">
          {isLoading ? (
            <p className="text-xs text-muted-foreground text-center py-8">Loading chats...</p>
          ) : filteredChats.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-3">
              <div className="h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                <MessageCircle className="h-6 w-6" />
              </div>
              <p className="text-xs text-muted-foreground">
                No personal chats yet. Find anyone by their @username!
              </p>
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5" onClick={() => setNewChatOpen(true)}>
                <MessageCirclePlus className="h-4 w-4" />
                Start Chatting
              </Button>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredChats.map((c) => {
                const name = c.is_group ? c.name || 'Group' : c.other_user?.full_name || 'Chat';
                const username = c.other_user?.username ? `@${c.other_user.username}` : null;
                const active = chatId === c.id;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      'group flex items-center gap-2 rounded-xl px-2.5 py-2.5 transition-colors',
                      active ? 'bg-emerald-500/15 text-foreground font-medium' : 'hover:bg-accent/60'
                    )}
                  >
                    <Link
                      to={`/personal/${c.id}`}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <Avatar className="h-10 w-10 shrink-0 border border-border">
                        <AvatarImage src={c.other_user?.avatar_url || ''} />
                        <AvatarFallback className="text-xs font-semibold bg-emerald-600/10 text-emerald-600">
                          {name.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-semibold truncate flex items-center gap-1">
                            {c.is_pinned && <Pin className="h-3 w-3 text-emerald-600 shrink-0" />}
                            {c.is_muted && <VolumeX className="h-3 w-3 text-muted-foreground shrink-0" />}
                            <span className="truncate">{name}</span>
                          </span>
                          {c.unread_count > 0 && (
                            <Badge className="h-4 px-1.5 text-[10px] bg-emerald-600">{c.unread_count}</Badge>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1 mt-0.5">
                          <p className="text-xs text-muted-foreground truncate flex-1">
                            {c.last_message?.content || (username ? username : 'Start conversation')}
                          </p>
                          {username && (
                            <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                              {username}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      title={c.is_pinned ? 'Unpin chat' : 'Pin chat'}
                      onClick={(e) => {
                        e.preventDefault();
                        if (!user?.id) return;
                        void personalChatService.togglePinChat(c.id, user.id, !c.is_pinned).then(() => {
                          void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
                          toast.success(c.is_pinned ? 'Chat unpinned' : 'Chat pinned');
                        });
                      }}
                      className={cn(
                        'p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground shrink-0',
                        c.is_pinned ? 'opacity-100 text-emerald-600' : 'opacity-0 group-hover:opacity-100'
                      )}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-2.5 border-t border-border flex items-center justify-between shrink-0 sticky bottom-0 z-20 bg-card pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <Button
            variant="ghost"
            size="sm"
            className="text-xs gap-1.5"
            onClick={() => void handleSwitchToCompany()}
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
      <main className={cn('flex-1 min-h-0 flex flex-col h-full max-h-full overflow-hidden', !chatId && 'hidden md:flex')}>
        <Outlet context={{ openNewChat: () => setNewChatOpen(true), openSetUsername: () => setSetUsernameOpen(true) }} />
      </main>

      <NewPersonalChatModal open={newChatOpen} onOpenChange={setNewChatOpen} />
      <SetUsernameModal open={setUsernameOpen} onClose={() => setSetUsernameOpen(false)} />
      <IncomingCallListener />
    </div>
  );
}
