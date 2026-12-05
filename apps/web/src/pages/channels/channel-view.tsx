import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday, differenceInMinutes } from 'date-fns';
import { toast } from 'sonner';
import {
  Hash,
  Search,
  Info,
  Paperclip,
  Send,
  Users,
  Reply,
  Pencil,
  Trash2,
  X,
  Check,
  MessageSquare,
  Video,
  Phone,
  Pin,
  Archive,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { useChannelMessages } from '@/hooks/use-channel-messages';
import { useTypingIndicator } from '@/hooks/use-typing-indicator';
import { isOnline } from '@/hooks/use-presence';
import { channelService } from '@/services/channel.service';
import { dmService } from '@/services/dm.service';
import type { MessageWithProfile } from '@/services/channel.service';
import { attachmentService } from '@/services/attachment.service';
import { meetingService, type MeetingRoomJoinInfo } from '@/services/meeting.service';
import { MeetingRoomModal } from '@/pages/meetings/meeting-room-modal';
import { EmojiPicker } from '@/components/chat/emoji-picker';
import { AttachmentList, PendingAttachmentsBar } from '@/components/chat/attachment-list';
import { ReactionBar } from '@/components/chat/reaction-bar';
import { ThreadDrawer, type ThreadParentMessage } from '@/components/chat/thread-drawer';
import { PinnedMessagesDialog } from '@/components/chat/pinned-messages-dialog';
import { MessageTick } from '@/components/ui/message-tick';
import { EntityNotFound } from '@/components/layout/entity-not-found';
import {
  getReceiptsForMessages,
  subscribeToReceipts,
  insertMentions,
  pinMessage,
  type ReceiptStatus,
} from '@/services/message-receipts.service';
import type { Meeting, MessageAttachment, MessageReaction } from '@/types';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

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

function formatMessageTime(dateStr: string) {
  return format(new Date(dateStr), 'h:mm a');
}

function formatDateSeparator(dateStr: string) {
  const date = new Date(dateStr);
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'MMMM d, yyyy');
}

function MessageSkeleton() {
  return (
    <div className="flex items-start gap-3 px-4 py-2">
      <Skeleton className="h-9 w-9 rounded-full shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3 w-16" />
        </div>
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-4 w-3/4 max-w-sm" />
      </div>
    </div>
  );
}

interface MessageActionsProps {
  message: MessageWithProfile;
  currentUserId: string;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onPin: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function MessageActions({
  message,
  currentUserId,
  onReact,
  onReply,
  onPin,
  onEdit,
  onDelete,
}: MessageActionsProps) {
  const isOwn = message.sender_id === currentUserId;

  return (
    <div className="absolute -top-4 right-3 hidden group-hover:flex items-center gap-0.5 bg-background border border-border rounded-md shadow-md px-1 py-0.5 z-10">
      {QUICK_REACTIONS.map((emoji) => (
        <Tooltip key={emoji}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => onReact(emoji)}
              className="text-sm hover:bg-accent rounded px-1 py-0.5 transition-colors"
            >
              {emoji}
            </button>
          </TooltipTrigger>
          <TooltipContent>{emoji}</TooltipContent>
        </Tooltip>
      ))}
      <Separator orientation="vertical" className="h-5 mx-0.5" />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onReply}>
            <Reply className="h-3.5 w-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Reply in thread</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onPin}>
            <Pin className="h-3.5 w-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Pin message</TooltipContent>
      </Tooltip>
      {isOwn && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Edit</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 hover:text-destructive"
                onClick={onDelete}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Delete</TooltipContent>
          </Tooltip>
        </>
      )}
    </div>
  );
}

interface MessageItemProps {
  message: MessageWithProfile;
  isCompact: boolean;
  currentUserId: string;
  receiptStatus?: ReceiptStatus;
  reactions?: MessageReaction[];
  attachments?: MessageAttachment[];
  replyCount?: number;
  onReact: (messageId: string, emoji: string, hasReacted?: boolean) => void;
  onReply: (message: MessageWithProfile) => void;
  onPin: (messageId: string) => void;
  onEdit: (message: MessageWithProfile) => void;
  onDelete: (messageId: string) => void;
}

function MessageItem({
  message,
  isCompact,
  currentUserId,
  receiptStatus,
  reactions,
  attachments,
  replyCount = 0,
  onReact,
  onReply,
  onPin,
  onEdit,
  onDelete,
}: MessageItemProps) {
  const senderName = message.sender?.full_name || 'Unknown';
  const isOwn = message.sender_id === currentUserId;

  return (
    <div
      className={cn(
        'relative group flex items-start gap-3 px-4 hover:bg-accent/30 transition-colors',
        isCompact ? 'py-0.5' : 'py-2'
      )}
    >
      {isCompact ? (
        <div className="w-9 shrink-0 text-right flex flex-col items-end">
          <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
            {formatMessageTime(message.created_at)}
            {isOwn && <MessageTick status={receiptStatus || 'sent'} />}
          </span>
        </div>
      ) : (
        <Avatar className="h-9 w-9 shrink-0 mt-0.5">
          <AvatarImage src={message.sender?.avatar_url || ''} />
          <AvatarFallback className="text-xs">{getInitials(senderName)}</AvatarFallback>
        </Avatar>
      )}

      <div className="flex-1 min-w-0">
        {!isCompact && (
          <div className="flex items-baseline gap-2 mb-0.5">
            <span className="text-sm font-semibold">{senderName}</span>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              {formatMessageTime(message.created_at)}
              {isOwn && <MessageTick status={receiptStatus || 'sent'} />}
            </span>
          </div>
        )}
        <p className="text-sm text-foreground break-words whitespace-pre-wrap">
          {message.content}
          {message.is_edited && (
            <span className="text-xs text-muted-foreground ml-1.5">(edited)</span>
          )}
        </p>
        <AttachmentList attachments={attachments} />
        <ReactionBar
          reactions={reactions}
          currentUserId={currentUserId}
          onToggleReaction={(emoji, mine) => onReact(message.id, emoji, mine)}
        />
        {replyCount > 0 && (
          <button
            type="button"
            onClick={() => onReply(message)}
            className="mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>
              {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
            </span>
          </button>
        )}
      </div>

      <MessageActions
        message={message}
        currentUserId={currentUserId}
        onReact={(emoji) => {
          const hasReacted = Boolean(
            reactions?.some((r) => r.user_id === currentUserId && r.emoji === emoji)
          );
          onReact(message.id, emoji, hasReacted);
        }}
        onReply={() => onReply(message)}
        onPin={() => onPin(message.id)}
        onEdit={() => onEdit(message)}
        onDelete={() => onDelete(message.id)}
      />
    </div>
  );
}

interface MemberDrawerProps {
  open: boolean;
  onClose: () => void;
  channelId: string;
  workspaceId?: string;
  canManage: boolean;
}

function MembersDrawer({ open, onClose, channelId, workspaceId, canManage }: MemberDrawerProps) {
  const queryClient = useQueryClient();
  const [addingUserId, setAddingUserId] = useState<string | null>(null);

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['channel-members', channelId],
    queryFn: () => channelService.getChannelMembers(channelId),
    enabled: open && !!channelId,
  });

  const { data: workspaceMembers = [] } = useQuery({
    queryKey: ['workspace-members', workspaceId],
    queryFn: () => dmService.getWorkspaceMembers(workspaceId!),
    enabled: open && canManage && !!workspaceId && workspaceId !== 'default',
  });

  const memberIds = new Set(members.map((m) => m.user_id));
  const addableMembers = workspaceMembers.filter((wm) => !memberIds.has(wm.user_id));

  const handleAddMember = async (uid: string) => {
    setAddingUserId(uid);
    try {
      await channelService.addMembers(channelId, [uid]);
      toast.success('Member added to channel');
      void queryClient.invalidateQueries({ queryKey: ['channel-members', channelId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setAddingUserId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="right" className="w-72 p-0">
        <SheetHeader className="px-4 py-3 border-b border-border">
          <SheetTitle className="flex items-center gap-2 text-sm font-semibold">
            <Users className="h-4 w-4" />
            Members ({members.length})
          </SheetTitle>
        </SheetHeader>
        <ScrollArea className="h-[calc(100vh-57px)]">
          <div className="p-2 space-y-3">
            {canManage && addableMembers.length > 0 && (
              <div className="border-b border-border pb-2">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Add from Workspace
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {addableMembers.map((wm) => (
                    <div
                      key={wm.user_id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-accent"
                    >
                      <span className="text-xs truncate">{wm.profile?.full_name || 'Member'}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px]"
                        disabled={addingUserId === wm.user_id}
                        onClick={() => void handleAddMember(wm.user_id)}
                      >
                        {addingUserId === wm.user_id ? 'Adding...' : 'Add'}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-2 py-2">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="flex-1 space-y-1">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-2.5 w-16" />
                  </div>
                </div>
              ))
            ) : members.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">No members found</p>
            ) : (
              members.map((member) => {
                const online = isOnline(
                  member.presence?.last_seen_at ?? null,
                  member.presence?.status ?? null
                );
                return (
                  <div
                    key={member.user_id}
                    className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-accent transition-colors"
                  >
                    <div className="relative shrink-0">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={member.profile?.avatar_url || ''} />
                        <AvatarFallback className="text-xs">
                          {getInitials(member.profile?.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <span
                        className={cn(
                          'absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-background',
                          online ? 'bg-emerald-500' : 'bg-slate-400'
                        )}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {member.profile?.full_name || 'Unknown'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {member.profile?.status_message || (online ? 'Online' : member.role)}
                      </p>
                    </div>
                    {member.role && member.role !== 'member' && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 shrink-0">
                        {member.role}
                      </Badge>
                    )}
                  </div>
                );
              })
            )}
          </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

export function ChannelView() {
  const { workspaceId, channelId } = useParams<{ workspaceId: string; channelId: string }>();
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [membersOpen, setMembersOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingMessage, setEditingMessage] = useState<MessageWithProfile | null>(null);
  const [editText, setEditText] = useState('');
  const [threadParent, setThreadParent] = useState<ThreadParentMessage | null>(null);
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [joinInfo, setJoinInfo] = useState<MeetingRoomJoinInfo | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wasAtBottomRef = useRef(true);

  const { typingText, notifyTyping } = useTypingIndicator(
    channelId ? `channel-${channelId}` : undefined,
    user?.id,
    profile?.full_name || user?.email?.split('@')[0] || 'User'
  );

  const { data: channel, isLoading: channelLoading, isError: channelError } = useQuery({
    queryKey: ['channel', channelId],
    queryFn: () => channelService.getChannel(channelId!),
    enabled: !!channelId,
  });

  const { data: channelMembers = [], isLoading: membersLoading } = useQuery({
    queryKey: ['channel-members', channelId],
    queryFn: () => channelService.getChannelMembers(channelId!),
    enabled: !!channelId,
  });

  const autoJoinedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!channel || channel.is_private || !user?.id || membersLoading) return;
    const isAlreadyMember = channelMembers.some((m) => m.user_id === user.id);
    if (isAlreadyMember || autoJoinedRef.current === `${channel.id}:${user.id}`) return;

    autoJoinedRef.current = `${channel.id}:${user.id}`;
    void channelService
      .joinChannel(channel.id, user.id)
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: ['channel-members', channelId] });
        void queryClient.invalidateQueries({ queryKey: ['channel-messages', channelId] });
        void queryClient.invalidateQueries({ queryKey: ['workspace-channels'] });
      })
      .catch(() => {});
  }, [channel, channelMembers, membersLoading, user?.id, channelId, queryClient]);

  const membersCount = channelMembers.length;

  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return channelMembers
      .filter(
        (m) =>
          m.profile?.full_name?.toLowerCase().includes(q) ||
          m.profile?.username?.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [mentionQuery, channelMembers]);

  const myChannelRole = channelMembers.find((m) => m.user_id === user?.id)?.role;
  const canManageChannel = myChannelRole === 'admin' || channel?.created_by === user?.id;

  const handleToggleArchive = async () => {
    if (!channel) return;
    const nextArchived = !channel.is_archived;
    try {
      const { error } = await supabase
        .from('channels')
        .update({ is_archived: nextArchived })
        .eq('id', channel.id);
      if (error) throw error;
      toast.success(nextArchived ? 'Channel archived' : 'Channel unarchived');
      void queryClient.invalidateQueries({ queryKey: ['channel', channelId] });
      void queryClient.invalidateQueries({ queryKey: ['workspace-channels'] });
    } catch {
      toast.error('Failed to update archive state');
    }
  };

  const {
    messages: rawMessages,
    loading: isLoading,
    loadingMore,
    hasMore,
    loadMore,
  } = useChannelMessages(channelId!);

  const messages = useMemo(() => {
    if (!searchTerm.trim()) return rawMessages;
    const q = searchTerm.toLowerCase();
    return rawMessages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        (m.sender?.full_name || '').toLowerCase().includes(q)
    );
  }, [rawMessages, searchTerm]);

  const messageIds = useMemo(() => messages.map((m) => m.id), [messages]);

  const [receipts, setReceipts] = useState<Record<string, ReceiptStatus>>({});

  useEffect(() => {
    if (!user?.id || !messageIds.length) return;
    const ownMessageIds = messages
      .filter((m) => m.sender_id === user.id)
      .map((m) => m.id);

    if (!ownMessageIds.length) return;

    getReceiptsForMessages(ownMessageIds).then((res) => {
      setReceipts((prev) => ({ ...prev, ...res }));
    });

    const sub = subscribeToReceipts(ownMessageIds, (msgId, status) => {
      setReceipts((prev) => ({ ...prev, [msgId]: status }));
    });

    return () => {
      sub.unsubscribe();
    };
  }, [messageIds, user?.id]);

  const { data: reactions = [] } = useQuery({
    queryKey: ['channel-reactions', channelId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => channelService.getReactions(messageIds),
  });

  const { data: attachmentsMap = {} } = useQuery({
    queryKey: ['channel-attachments', channelId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => attachmentService.getAttachmentsForMessages(messageIds),
  });

  const { data: replyCounts = {} } = useQuery({
    queryKey: ['thread-reply-counts', channelId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => channelService.getReplyCounts(messageIds),
  });

  const reactionsByMessage = useMemo(() => {
    const map: Record<string, MessageReaction[]> = {};
    for (const r of reactions) {
      if (!map[r.message_id]) map[r.message_id] = [];
      map[r.message_id].push(r);
    }
    return map;
  }, [reactions]);

  const sendMutation = useMutation({
    mutationFn: async ({ content, files }: { content: string; files: File[] }) => {
      const text = content || (files.length > 0 ? 'Shared an attachment' : '');
      const type =
        files.length > 0 ? (files[0].type.startsWith('image/') ? 'image' : 'file') : 'text';
      const msg = await channelService.sendMessage(channelId!, user!.id, text, type);
      if (text) {
        insertMentions(msg.id, text, { channelId }).catch(console.error);
      }
      if (files.length > 0) {
        const wsId = workspaceId || channel?.workspace_id || 'workspace';
        await Promise.all(files.map((f) => attachmentService.uploadForMessage(wsId, msg.id, f)));
      }
    },
    onSuccess: () => {
      setPendingFiles([]);
      void queryClient.invalidateQueries({ queryKey: ['channel-messages', channelId] });
      void queryClient.invalidateQueries({ queryKey: ['channel-attachments', channelId] });
      scrollToBottom();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to send message'),
  });

  const reactMutation = useMutation({
    mutationFn: async ({
      messageId,
      emoji,
      hasReacted,
    }: {
      messageId: string;
      emoji: string;
      hasReacted?: boolean;
    }) => {
      if (hasReacted) {
        await channelService.removeReaction(messageId, user!.id, emoji);
      } else {
        await channelService.addReaction(messageId, user!.id, emoji);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['channel-reactions', channelId] });
    },
    onError: () => toast.error('Failed to update reaction'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (messageId: string) => {
      const { error } = await supabase
        .from('messages')
        .update({ is_deleted: true })
        .eq('id', messageId);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['channel-messages', channelId] }),
    onError: () => toast.error('Failed to delete message'),
  });

  const editMutation = useMutation({
    mutationFn: async ({ messageId, content }: { messageId: string; content: string }) => {
      const { error } = await supabase
        .from('messages')
        .update({ content, is_edited: true, edited_at: new Date().toISOString() })
        .eq('id', messageId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['channel-messages', channelId] });
      setEditingMessage(null);
      setEditText('');
    },
    onError: () => toast.error('Failed to edit message'),
  });

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!isLoading && messages.length > 0 && wasAtBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'instant' });
    }
  }, [messages.length, isLoading]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const threshold = 100;
    wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
  }, []);

  const handleSend = () => {
    const content = composerText.trim();
    if ((!content && pendingFiles.length === 0) || !user || sendMutation.isPending) return;
    const filesToSend = [...pendingFiles];
    setComposerText('');
    sendMutation.mutate({ content, files: filesToSend });
  };

  const handleStartHuddle = async () => {
    if (!workspaceId || !user) return;
    try {
      const mtg = await meetingService.createMeeting({
        workspaceId,
        hostId: user.id,
        title: `#${channel?.name || 'channel'} Huddle`,
        type: 'video',
        instant: true,
      });
      const info = await meetingService.joinMeetingRoom(mtg.id, user.id);
      setJoinInfo(info);
      setActiveMeeting(mtg);

      // Post broadcast message into channel
      await channelService.sendMessage(
        channelId!,
        user.id,
        `📹 Live Huddle started in #${channel?.name || 'channel'}. Join the call room now!`,
        'text'
      );
      void queryClient.invalidateQueries({ queryKey: ['channel-messages', channelId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start channel huddle');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (editingMessage && editText.trim()) {
        editMutation.mutate({ messageId: editingMessage.id, content: editText.trim() });
      }
    }
    if (e.key === 'Escape') {
      setEditingMessage(null);
      setEditText('');
    }
  };

  useEffect(() => {
    const handleGlobalEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (threadParent) setThreadParent(null);
        if (membersOpen) setMembersOpen(false);
      }
    };
    window.addEventListener('keydown', handleGlobalEsc);
    return () => window.removeEventListener('keydown', handleGlobalEsc);
  }, [threadParent, membersOpen]);

  const isCompact = (index: number) => {
    if (index === 0) return false;
    const curr = messages[index];
    const prev = messages[index - 1];
    if (curr.sender_id !== prev.sender_id) return false;
    return differenceInMinutes(new Date(curr.created_at), new Date(prev.created_at)) < 5;
  };

  const getDateSeparator = (index: number) => {
    if (index === 0) return formatDateSeparator(messages[0].created_at);
    const curr = new Date(messages[index].created_at);
    const prev = new Date(messages[index - 1].created_at);
    if (curr.toDateString() !== prev.toDateString()) {
      return formatDateSeparator(messages[index].created_at);
    }
    return null;
  };

  if (!channelId) return null;

  if (!channelLoading && (channelError || !channel)) {
    return (
      <EntityNotFound
        entityName="Channel"
        description="This channel could not be found or you do not have permission to access it."
        backUrl={`/w/${workspaceId || 'default'}`}
      />
    );
  }

  return (
    <div className="flex flex-col h-full max-h-full overflow-hidden">
      {/* Channel Header */}
      <header className="h-14 border-b border-border bg-card px-4 flex items-center gap-3 shrink-0 sticky top-0 z-20 shadow-xs">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Hash className="h-5 w-5 text-muted-foreground shrink-0" />
          <span className="font-semibold text-sm truncate">{channel?.name || channelId}</span>
          {channel?.topic && (
            <>
              <Separator orientation="vertical" className="h-4" />
              <span className="text-xs text-muted-foreground truncate">{channel.topic}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10"
            onClick={() => void handleStartHuddle()}
            title="Start Huddle"
          >
            <Video className="h-4 w-4" />
            <span className="hidden sm:inline">Huddle</span>
          </Button>
          {membersCount != null && (
            <Badge
              variant="secondary"
              className="text-xs px-2 py-0.5 gap-1 cursor-pointer"
              onClick={() => setMembersOpen(true)}
            >
              <Users className="h-3 w-3" />
              {membersCount}
            </Badge>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant={searchOpen ? 'secondary' : 'ghost'}
                size="icon"
                className="h-8 w-8"
                onClick={() => {
                  setSearchOpen((s) => !s);
                  if (searchOpen) setSearchTerm('');
                }}
              >
                <Search className="h-4 w-4 text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Search in channel</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setPinnedOpen(true)}
              >
                <Pin className="h-4 w-4 text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Pinned messages</TooltipContent>
          </Tooltip>
          {canManageChannel && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={channel?.is_archived ? 'secondary' : 'ghost'}
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => void handleToggleArchive()}
                >
                  <Archive className="h-4 w-4 text-muted-foreground" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{channel?.is_archived ? 'Unarchive channel' : 'Archive channel'}</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setMembersOpen(true)}
              >
                <Info className="h-4 w-4 text-muted-foreground" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Channel info & members</TooltipContent>
          </Tooltip>
        </div>
      </header>

      {searchOpen && (
        <div className="px-4 py-2 border-b border-border bg-muted/30 flex items-center gap-2 shrink-0">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Filter messages in #${channel?.name || 'channel'}...`}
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

      {/* Message List */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain" ref={scrollAreaRef} onScroll={handleScroll}>
        {isLoading ? (
          <div className="py-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <MessageSkeleton key={i} />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <div className="h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
              <Hash className="h-7 w-7" />
            </div>
            <h3 className="font-semibold text-lg">
              {searchTerm ? 'No matching messages' : `Welcome to #${channel?.name || channelId}!`}
            </h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm">
              {searchTerm
                ? 'Try a different search keyword.'
                : channel?.description ||
                  'This is the start of the channel. Send a message to get the conversation going.'}
            </p>
          </div>
        ) : (
          <div className="py-4">
            {hasMore && (
              <div className="flex justify-center pb-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground hover:text-foreground h-7"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading older messages...' : '↑ Load older messages'}
                </Button>
              </div>
            )}
            {messages.map((message, index) => {
              const dateSep = getDateSeparator(index);
              const compact = isCompact(index);

              return (
                <React.Fragment key={message.id}>
                  {dateSep && (
                    <div className="flex items-center gap-3 px-4 py-3">
                      <div className="flex-1 h-px bg-border" />
                      <span className="text-xs text-muted-foreground font-medium px-2">
                        {dateSep}
                      </span>
                      <div className="flex-1 h-px bg-border" />
                    </div>
                  )}

                  {editingMessage?.id === message.id ? (
                    <div className="px-4 py-2">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-9 w-9 shrink-0 mt-0.5">
                          <AvatarImage src={message.sender?.avatar_url || ''} />
                          <AvatarFallback className="text-xs">
                            {getInitials(message.sender?.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <Textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            onKeyDown={handleEditKeyDown}
                            className="min-h-[60px] text-sm resize-none"
                            autoFocus
                          />
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-xs text-muted-foreground">
                              Enter to save · Esc to cancel
                            </span>
                            <div className="ml-auto flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => {
                                  setEditingMessage(null);
                                  setEditText('');
                                }}
                              >
                                <X className="h-3.5 w-3.5 mr-1" /> Cancel
                              </Button>
                              <Button
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() =>
                                  editMutation.mutate({
                                    messageId: message.id,
                                    content: editText.trim(),
                                  })
                                }
                                disabled={!editText.trim()}
                              >
                                <Check className="h-3.5 w-3.5 mr-1" /> Save
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <MessageItem
                      message={message}
                      isCompact={compact}
                      currentUserId={user?.id || ''}
                      receiptStatus={receipts[message.id]}
                      reactions={reactionsByMessage[message.id]}
                      attachments={attachmentsMap[message.id]}
                      replyCount={replyCounts[message.id] ?? 0}
                      onReact={(messageId, emoji, hasReacted) =>
                        reactMutation.mutate({ messageId, emoji, hasReacted })
                      }
                      onReply={(msg) => setThreadParent(msg)}
                      onPin={(messageId) => {
                        void pinMessage(messageId, { channelId }).then(() => {
                          void queryClient.invalidateQueries({ queryKey: ['pinned-messages', channelId] });
                          toast.success('Message pinned');
                        });
                      }}
                      onEdit={(msg) => {
                        setEditingMessage(msg);
                        setEditText(msg.content);
                      }}
                      onDelete={(messageId) => {
                        if (confirm('Delete this message?')) deleteMutation.mutate(messageId);
                      }}
                    />
                  )}
                </React.Fragment>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="px-2.5 sm:px-4 py-2 border-t border-border bg-card shrink-0 sticky bottom-0 z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-xs relative">
        {/* @Mention Autocomplete Popover */}
        {mentionQuery !== null && mentionSuggestions.length > 0 && (
          <div className="absolute bottom-full left-4 mb-1 w-64 rounded-lg border border-border bg-popover p-1 shadow-lg z-30">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
              Mention teammate
            </p>
            {mentionSuggestions.map((m) => (
              <button
                key={m.user_id}
                type="button"
                onClick={() => {
                  const handle =
                    m.profile?.username ||
                    (m.profile?.full_name || 'user').trim().replace(/\s+/g, '_');
                  setComposerText((prev) => prev.replace(/@([a-zA-Z0-9_.-]*)$/, `@${handle} `));
                  setMentionQuery(null);
                  composerRef.current?.focus();
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-accent text-left"
              >
                <Avatar className="h-5 w-5">
                  <AvatarImage src={m.profile?.avatar_url || ''} />
                  <AvatarFallback className="text-[9px]">
                    {getInitials(m.profile?.full_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate font-medium">{m.profile?.full_name || 'Member'}</span>
              </button>
            ))}
          </div>
        )}

        <div className="h-5 px-1 mb-1">
          {typingText && (
            <span className="text-xs text-muted-foreground italic">{typingText}</span>
          )}
        </div>

        {channel?.is_archived ? (
          <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-center text-xs text-muted-foreground">
            This channel has been archived. Messages are read-only.
          </div>
        ) : (
        <div className="border border-border rounded-lg bg-card overflow-hidden focus-within:ring-1 focus-within:ring-ring transition-shadow">
          <PendingAttachmentsBar
            files={pendingFiles}
            onRemove={(idx) => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
          />
          <Textarea
            ref={composerRef}
            value={composerText}
            onChange={(e) => {
              const val = e.target.value;
              setComposerText(val);
              notifyTyping();
              const match = val.match(/@([a-zA-Z0-9_]*)$/);
              setMentionQuery(match ? match[1] : null);
            }}
            onKeyDown={handleKeyDown}
            placeholder={`Message #${channel?.name || channelId}`}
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
                const files = Array.from(e.target.files || []);
                for (const f of files) {
                  const err = attachmentService.validateFile(f);
                  if (err) {
                    toast.error(err);
                    return;
                  }
                }
                setPendingFiles((prev) => [...prev, ...files]);
                e.target.value = '';
              }}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Attach file</TooltipContent>
            </Tooltip>
            <EmojiPicker
              onSelect={(emoji) => {
                setComposerText((t) => t + emoji);
                composerRef.current?.focus();
              }}
            />
            <div className="flex-1" />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  className="h-8 w-8"
                  onClick={handleSend}
                  disabled={
                    (!composerText.trim() && pendingFiles.length === 0) || sendMutation.isPending
                  }
                >
                  <Send className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Send message (Enter)</TooltipContent>
            </Tooltip>
          </div>
        </div>
        )}
      </div>

      {/* Pinned Messages Dialog */}
      <PinnedMessagesDialog
        open={pinnedOpen}
        onOpenChange={setPinnedOpen}
        context={{ channelId }}
        title={`Pinned in #${channel?.name || 'channel'}`}
      />

      {/* Members Drawer */}
      <MembersDrawer
        open={membersOpen}
        onClose={() => setMembersOpen(false)}
        channelId={channelId}
        workspaceId={workspaceId || channel?.workspace_id}
        canManage={canManageChannel}
      />

      {/* Thread Drawer */}
      <ThreadDrawer parentMessage={threadParent} onClose={() => setThreadParent(null)} />

      {/* Channel Huddle Room Modal */}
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
