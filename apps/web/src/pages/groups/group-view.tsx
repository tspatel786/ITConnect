import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday, differenceInMinutes } from 'date-fns';
import {
  Users,
  Paperclip,
  Send,
  Reply,
  Pencil,
  Trash2,
  X,
  Check,
  Info,
  Search,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { useTypingIndicator } from '@/hooks/use-typing-indicator';
import { groupService, type GroupMessageWithProfile } from '@/services/group.service';
import { channelService } from '@/services/channel.service';
import { attachmentService } from '@/services/attachment.service';
import { meetingService } from '@/services/meeting.service';
import { EmojiPicker } from '@/components/chat/emoji-picker';
import { AttachmentList, PendingAttachmentsBar } from '@/components/chat/attachment-list';
import { ReactionBar } from '@/components/chat/reaction-bar';
import { ThreadDrawer, type ThreadParentMessage } from '@/components/chat/thread-drawer';
import { MeetingRoomModal } from '@/pages/meetings/meeting-room-modal';
import { EntityNotFound } from '@/components/layout/entity-not-found';
import type { Meeting, MessageAttachment, MessageReaction } from '@/types';
import type { MeetingRoomJoinInfo } from '@/services/meeting.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🎉'];

function getInitials(name?: string | null) {
  if (!name) return 'U';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);
}

function formatDateSeparator(dateStr: string) {
  const date = new Date(dateStr);
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'MMMM d, yyyy');
}

export function GroupView() {
  const { workspaceId, groupId } = useParams<{ workspaceId: string; groupId: string }>();
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingMsg, setEditingMsg] = useState<GroupMessageWithProfile | null>(null);
  const [editText, setEditText] = useState('');
  const [threadParent, setThreadParent] = useState<ThreadParentMessage | null>(null);
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [joinInfo, setJoinInfo] = useState<MeetingRoomJoinInfo | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const wasAtBottomRef = useRef(true);

  const { typingText, notifyTyping } = useTypingIndicator(
    groupId ? `group-${groupId}` : undefined,
    user?.id,
    profile?.full_name || user?.email?.split('@')[0] || 'User'
  );

  const { data: group, isLoading: groupLoading, isError: groupError } = useQuery({
    queryKey: ['group', groupId],
    enabled: !!groupId,
    queryFn: () => groupService.getGroup(groupId!),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['group-members', groupId],
    enabled: !!groupId,
    queryFn: () => groupService.getGroupMembers(groupId!),
  });

  const { data: rawMessages = [], isLoading } = useQuery({
    queryKey: ['group-messages', groupId],
    enabled: !!groupId,
    queryFn: () => groupService.getGroupMessages(groupId!),
  });

  useEffect(() => {
    if (!groupId) return;
    if (user) void groupService.markGroupRead(groupId, user.id);
    const sub = groupService.subscribeToGroup(groupId, () => {
      void queryClient.invalidateQueries({ queryKey: ['group-messages', groupId] });
      if (user) void groupService.markGroupRead(groupId, user.id);
    });
    return () => {
      void supabase.removeChannel(sub);
    };
  }, [groupId, user, queryClient]);

  const messages = useMemo(() => {
    const chrono = [...rawMessages].reverse();
    if (!searchTerm.trim()) return chrono;
    const q = searchTerm.toLowerCase();
    return chrono.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        (m.sender?.full_name || '').toLowerCase().includes(q)
    );
  }, [rawMessages, searchTerm]);

  const messageIds = useMemo(() => messages.map((m) => m.id), [messages]);

  const { data: reactions = [] } = useQuery({
    queryKey: ['group-reactions', groupId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => channelService.getReactions(messageIds),
  });

  const { data: attachmentsMap = {} } = useQuery({
    queryKey: ['group-attachments', groupId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => attachmentService.getAttachmentsForMessages(messageIds),
  });

  const reactionsByMessage = useMemo(() => {
    const map: Record<string, MessageReaction[]> = {};
    for (const r of reactions) {
      if (!map[r.message_id]) map[r.message_id] = [];
      map[r.message_id].push(r);
    }
    return map;
  }, [reactions]);

  useEffect(() => {
    if (!isLoading && messages.length > 0 && wasAtBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'instant' });
    }
  }, [messages.length, isLoading]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!groupId || !user) throw new Error('Missing context');
      const content = composerText.trim() || (pendingFiles.length > 0 ? 'Shared an attachment' : '');
      if (!content) return;
      const type = pendingFiles.length > 0
        ? pendingFiles[0].type.startsWith('image/')
          ? 'image'
          : 'file'
        : 'text';
      const msg = await groupService.sendMessage(groupId, user.id, content, type);
      if (workspaceId && pendingFiles.length > 0) {
        await Promise.all(
          pendingFiles.map((f) => attachmentService.uploadForMessage(workspaceId, msg.id, f))
        );
      }
    },
    onSuccess: () => {
      setComposerText('');
      setPendingFiles([]);
      void queryClient.invalidateQueries({ queryKey: ['group-messages', groupId] });
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to send'),
  });

  const handleToggleReaction = async (messageId: string, emoji: string, hasReacted?: boolean) => {
    if (!user) return;
    try {
      if (hasReacted) {
        await channelService.removeReaction(messageId, user.id, emoji);
      } else {
        await channelService.addReaction(messageId, user.id, emoji);
      }
      void queryClient.invalidateQueries({ queryKey: ['group-reactions', groupId] });
    } catch {
      toast.error('Failed to update reaction');
    }
  };

  const handleStartHuddle = async () => {
    if (!workspaceId || !user) return;
    try {
      const mtg = await meetingService.createMeeting({
        workspaceId,
        hostId: user.id,
        title: `${group?.name || 'Group'} Huddle`,
        type: 'video',
        instant: true,
      });
      const info = await meetingService.joinMeetingRoom(mtg.id, user.id);
      setJoinInfo(info);
      setActiveMeeting(mtg);

      // Post broadcast message into group
      await groupService.sendMessage(
        groupId!,
        user.id,
        `📹 Live Group Huddle started by ${profile?.full_name || 'Host'}. Join the call room now!`,
        'text'
      );
      void queryClient.invalidateQueries({ queryKey: ['group-messages', groupId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start huddle');
    }
  };

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
  }, []);

  if (!groupId) return null;

  if (!groupLoading && (groupError || !group)) {
    return (
      <EntityNotFound
        entityName="Group"
        description="This group could not be found or you do not have permission to access it."
        backUrl={`/w/${workspaceId || 'default'}`}
      />
    );
  }

  return (
    <div className="flex flex-col h-full max-h-full overflow-hidden">
      <header className="h-14 border-b border-border bg-card px-4 flex items-center gap-3 shrink-0 sticky top-0 z-20 shadow-xs">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Users className="h-5 w-5 text-muted-foreground shrink-0" />
          <span className="font-semibold text-sm truncate">{group?.name || 'Group'}</span>
          {group?.description && (
            <>
              <Separator orientation="vertical" className="h-4" />
              <span className="text-xs text-muted-foreground truncate">{group.description}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Badge
            variant="secondary"
            className="text-xs px-2 py-0.5 gap-1 cursor-pointer"
            onClick={() => setMembersOpen(true)}
          >
            <Users className="h-3 w-3" />
            {members.length}
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => void handleStartHuddle()}
            title="Start group huddle"
          >
            <Video className="h-4 w-4 text-muted-foreground" />
          </Button>
          <Button
            variant={searchOpen ? 'secondary' : 'ghost'}
            size="icon"
            className="h-8 w-8"
            onClick={() => {
              setSearchOpen((s) => !s);
              if (searchOpen) setSearchTerm('');
            }}
            title="Search in group"
          >
            <Search className="h-4 w-4 text-muted-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setMembersOpen(true)}
            title="Group members"
          >
            <Info className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      </header>

      {searchOpen && (
        <div className="px-4 py-2 border-b border-border bg-muted/30 flex items-center gap-2 shrink-0">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter messages in this group..."
            className="h-7 text-xs flex-1"
            autoFocus
          />
          {searchTerm && (
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setSearchTerm('')}>
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain" onScroll={handleScroll}>
        {isLoading ? (
          <div className="p-4 space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-4 w-64" />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <div className="h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="font-semibold text-lg">{group?.name || 'Group Chat'}</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              {group?.description || 'Start collaborating with your group members.'}
            </p>
          </div>
        ) : (
          <div className="py-4">
            {messages.map((msg, idx) => {
              const prev = idx > 0 ? messages[idx - 1] : null;
              const showDate =
                !prev ||
                new Date(msg.created_at).toDateString() !== new Date(prev.created_at).toDateString();
              const compact =
                !!prev &&
                prev.sender_id === msg.sender_id &&
                differenceInMinutes(new Date(msg.created_at), new Date(prev.created_at)) < 5;
              const isOwn = msg.sender_id === user?.id;
              const msgAttachments: MessageAttachment[] = attachmentsMap[msg.id] ?? [];

              return (
                <React.Fragment key={msg.id}>
                  {showDate && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <div className="flex-1 h-px bg-border" />
                      <span className="text-xs text-muted-foreground font-medium">
                        {formatDateSeparator(msg.created_at)}
                      </span>
                      <div className="flex-1 h-px bg-border" />
                    </div>
                  )}

                  {editingMsg?.id === msg.id ? (
                    <div className="px-4 py-2">
                      <Textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="min-h-[60px] text-sm"
                        autoFocus
                      />
                      <div className="flex gap-1 mt-1.5">
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          onClick={async () => {
                            await supabase
                              .from('messages')
                              .update({ content: editText.trim(), is_edited: true })
                              .eq('id', msg.id);
                            setEditingMsg(null);
                            void queryClient.invalidateQueries({ queryKey: ['group-messages', groupId] });
                          }}
                        >
                          <Check className="h-3.5 w-3.5 mr-1" /> Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => setEditingMsg(null)}
                        >
                          <X className="h-3.5 w-3.5 mr-1" /> Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={cn(
                        'relative group flex items-start gap-3 px-4 hover:bg-accent/30 transition-colors',
                        compact ? 'py-0.5' : 'py-2'
                      )}
                    >
                      {compact ? (
                        <div className="w-9 shrink-0" />
                      ) : (
                        <Avatar className="h-9 w-9 shrink-0 mt-0.5">
                          <AvatarImage src={msg.sender?.avatar_url || ''} />
                          <AvatarFallback className="text-xs">
                            {getInitials(msg.sender?.full_name)}
                          </AvatarFallback>
                        </Avatar>
                      )}
                      <div className="flex-1 min-w-0">
                        {!compact && (
                          <div className="flex items-baseline gap-2 mb-0.5">
                            <span className="text-sm font-semibold">
                              {msg.sender?.full_name || 'Unknown'}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {format(new Date(msg.created_at), 'h:mm a')}
                            </span>
                          </div>
                        )}
                        <p className="text-sm whitespace-pre-wrap break-words">
                          {msg.content}
                          {msg.is_edited && (
                            <span className="text-xs text-muted-foreground ml-1.5">(edited)</span>
                          )}
                        </p>
                        <AttachmentList attachments={msgAttachments} />
                        <ReactionBar
                          reactions={reactionsByMessage[msg.id]}
                          currentUserId={user?.id || ''}
                          onToggleReaction={(emoji, mine) =>
                            void handleToggleReaction(msg.id, emoji, mine)
                          }
                        />
                      </div>

                      <div className="absolute -top-4 right-3 hidden group-hover:flex items-center gap-0.5 bg-background border border-border rounded-md shadow-md px-1 py-0.5 z-10">
                        {QUICK_REACTIONS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleToggleReaction(msg.id, emoji, false)}
                            className="text-sm hover:bg-accent rounded px-1 py-0.5"
                          >
                            {emoji}
                          </button>
                        ))}
                        <Separator orientation="vertical" className="h-5 mx-0.5" />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setThreadParent(msg)}
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </Button>
                        {isOwn && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => {
                                setEditingMsg(msg);
                                setEditText(msg.content);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 hover:text-destructive"
                              onClick={async () => {
                                await supabase
                                  .from('messages')
                                  .update({ is_deleted: true })
                                  .eq('id', msg.id);
                                void queryClient.invalidateQueries({ queryKey: ['group-messages', groupId] });
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="px-2.5 sm:px-4 py-2 border-t border-border bg-card shrink-0 sticky bottom-0 z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-xs">
        <div className="h-5 px-1 mb-1">
          {typingText && (
            <span className="text-xs text-muted-foreground italic">{typingText}</span>
          )}
        </div>
        <div className="border border-border rounded-lg bg-card overflow-hidden">
          <PendingAttachmentsBar
            files={pendingFiles}
            onRemove={(idx) => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
          />
          <Textarea
            value={composerText}
            onChange={(e) => {
              setComposerText(e.target.value);
              notifyTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMutation.mutate();
              }
            }}
            placeholder={`Message ${group?.name || 'group'}`}
            className="min-h-[44px] max-h-48 border-0 resize-none focus-visible:ring-0 text-sm py-3 px-3 bg-transparent"
            rows={1}
          />
          <div className="flex items-center gap-1 px-2 pb-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const chosen = Array.from(e.target.files || []);
                setPendingFiles((prev) => [...prev, ...chosen]);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={() => fileInputRef.current?.click()}
              title="Attach file"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <EmojiPicker onSelect={(emoji) => setComposerText((t) => t + emoji)} />
            <div className="flex-1" />
            <Button
              size="icon"
              className="h-8 w-8"
              disabled={(!composerText.trim() && pendingFiles.length === 0) || sendMutation.isPending}
              onClick={() => sendMutation.mutate()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Members Drawer */}
      <Sheet open={membersOpen} onOpenChange={setMembersOpen}>
        <SheetContent side="right" className="w-72 p-0">
          <SheetHeader className="px-4 py-3 border-b border-border">
            <SheetTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4" />
              Members ({members.length})
            </SheetTitle>
          </SheetHeader>
          <ScrollArea className="h-[calc(100vh-57px)]">
            <div className="p-2 space-y-1">
              {members.map((m) => (
                <div key={m.user_id} className="flex items-center gap-3 px-2 py-2 rounded-md">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={m.profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xs">
                      {getInitials(m.profile?.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {m.profile?.full_name || 'Unknown'}
                    </p>
                    <p className="text-xs text-muted-foreground capitalize">{m.role}</p>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <ThreadDrawer parentMessage={threadParent} onClose={() => setThreadParent(null)} />

      <MeetingRoomModal
        meeting={activeMeeting}
        joinInfo={joinInfo}
        onClose={() => {
          setActiveMeeting(null);
          setJoinInfo(null);
        }}
      />
    </div>
  );
}
