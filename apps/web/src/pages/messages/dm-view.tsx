import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Phone,
  Paperclip,
  Send,
  Pencil,
  Trash2,
  Users,
  Check,
  X,
  Reply,
  MessageSquare,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useDMMessages } from '@/hooks/use-dm-messages';
import { useTypingIndicator } from '@/hooks/use-typing-indicator';
import { dmService } from '@/services/dm.service';
import type { ConversationMemberWithProfile, MessageWithSender } from '@/services/dm.service';
import { channelService } from '@/services/channel.service';
import { attachmentService } from '@/services/attachment.service';
import { meetingService, type MeetingRoomJoinInfo } from '@/services/meeting.service';
import { EmojiPicker } from '@/components/chat/emoji-picker';
import { AttachmentList, PendingAttachmentsBar } from '@/components/chat/attachment-list';
import { ReactionBar } from '@/components/chat/reaction-bar';
import { ThreadDrawer, type ThreadParentMessage } from '@/components/chat/thread-drawer';
import { MeetingRoomModal } from '@/pages/meetings/meeting-room-modal';
import { MessageTick } from '@/components/ui/message-tick';
import { EntityNotFound } from '@/components/layout/entity-not-found';
import {
  getReceiptsForMessages,
  subscribeToReceipts,
  insertMentions,
  type ReceiptStatus,
} from '@/services/message-receipts.service';
import type { Meeting, MessageAttachment, MessageReaction } from '@/types';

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

function formatTime(ts: string) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateSeparator(ts: string) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

function isOnline(presence: ConversationMemberWithProfile['presence']) {
  if (!presence) return false;
  if (presence.status === 'offline') return false;
  const diff = Date.now() - new Date(presence.last_seen_at).getTime();
  return diff < 75_000;
}

function statusDotClass(presence: ConversationMemberWithProfile['presence']) {
  if (!presence || presence.status === 'offline') return 'bg-slate-400';
  if (presence.status === 'online' && isOnline(presence)) return 'bg-emerald-500';
  if (presence.status === 'away') return 'bg-amber-500';
  if (presence.status === 'dnd') return 'bg-rose-500';
  return 'bg-slate-400';
}

interface MessageRowProps {
  msg: MessageWithSender;
  prevMsg: MessageWithSender | null;
  currentUserId: string;
  receiptStatus?: ReceiptStatus;
  reactions?: MessageReaction[];
  attachments?: MessageAttachment[];
  replyCount?: number;
  onReact: (messageId: string, emoji: string, hasReacted?: boolean) => void;
  onReply: (msg: MessageWithSender) => void;
  onEdit: (msg: MessageWithSender) => void;
  onDelete: (messageId: string) => void;
}

function MessageRow({
  msg,
  prevMsg,
  currentUserId,
  receiptStatus,
  reactions,
  attachments,
  replyCount = 0,
  onReact,
  onReply,
  onEdit,
  onDelete,
}: MessageRowProps) {
  const [hovering, setHovering] = useState(false);
  const isMe = msg.sender_id === currentUserId;

  const isSameSender =
    prevMsg &&
    prevMsg.sender_id === msg.sender_id &&
    new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() < 5 * 60 * 1000;

  if (msg.is_deleted) {
    return (
      <div className="px-4 py-0.5 text-xs text-muted-foreground italic">Message deleted</div>
    );
  }

  return (
    <div
      className={cn(
        'group relative flex gap-3 px-4 hover:bg-muted/30 py-0.5',
        !isSameSender && 'pt-2'
      )}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <div className="w-9 shrink-0">
        {!isSameSender ? (
          <Avatar className="h-9 w-9">
            <AvatarImage src={msg.sender?.avatar_url || ''} />
            <AvatarFallback className="text-xs">
              {getInitials(msg.sender?.full_name)}
            </AvatarFallback>
          </Avatar>
        ) : null}
      </div>

      <div className="flex-1 min-w-0">
        {!isSameSender && (
          <div className="flex items-baseline gap-2 mb-0.5">
            <span className="font-semibold text-sm">{msg.sender?.full_name || 'Unknown'}</span>
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              {formatTime(msg.created_at)}
              {isMe && <MessageTick status={receiptStatus || 'sent'} />}
            </span>
          </div>
        )}
        <p className="text-sm break-words whitespace-pre-wrap">
          {msg.content}
          {msg.is_edited && (
            <span className="text-[10px] text-muted-foreground ml-1">(edited)</span>
          )}
        </p>
        <AttachmentList attachments={attachments} />
        <ReactionBar
          reactions={reactions}
          currentUserId={currentUserId}
          onToggleReaction={(emoji, mine) => onReact(msg.id, emoji, mine)}
        />
        {replyCount > 0 && (
          <button
            type="button"
            onClick={() => onReply(msg)}
            className="mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/10"
          >
            <MessageSquare className="h-3 w-3" />
            {replyCount} {replyCount === 1 ? 'reply' : 'replies'}
          </button>
        )}
      </div>

      {hovering && (
        <div className="absolute right-4 top-0 -translate-y-1/2 flex items-center gap-0.5 bg-background border border-border rounded-md shadow-md px-1 py-0.5 z-10">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onReact(msg.id, emoji, false)}
              className="text-sm hover:bg-muted rounded px-0.5 transition-colors"
            >
              {emoji}
            </button>
          ))}
          <Separator orientation="vertical" className="h-4 mx-0.5" />
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => onReply(msg)}
            title="Reply in thread"
          >
            <Reply className="h-3 w-3" />
          </Button>
          {msg.sender_id === currentUserId && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => onEdit(msg)}
              >
                <Pencil className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-destructive hover:text-destructive"
                onClick={() => onDelete(msg.id)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function DmView() {
  const { workspaceId, conversationId } = useParams<{
    workspaceId: string;
    conversationId: string;
  }>();
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [editingMsg, setEditingMsg] = useState<MessageWithSender | null>(null);
  const [editText, setEditText] = useState('');
  const [membersOpen, setMembersOpen] = useState(false);
  const [threadParent, setThreadParent] = useState<ThreadParentMessage | null>(null);
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [joinInfo, setJoinInfo] = useState<MeetingRoomJoinInfo | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [nearBottom, setNearBottom] = useState(true);

  const { typingText, notifyTyping } = useTypingIndicator(
    conversationId ? `dm-${conversationId}` : undefined,
    user?.id,
    profile?.full_name || user?.email?.split('@')[0] || 'User'
  );

  const {
    messages,
    loading: isLoading,
    loadingMore,
    hasMore,
    loadMore,
  } = useDMMessages(conversationId!);

  const { data: conversation, isLoading: convLoading, isError: convError } = useQuery({
    queryKey: ['dm-conversation', conversationId],
    queryFn: () => dmService.getConversation(conversationId!),
    enabled: !!conversationId,
  });

  const { data: members = [] } = useQuery({
    queryKey: ['dm-members', conversationId],
    queryFn: () => dmService.getConversationMembers(conversationId!),
    enabled: !!conversationId,
  });

  const otherMembers = members.filter((m) => m.user_id !== user?.id);
  const isGroup = conversation?.is_group ?? false;

  const headerName = isGroup
    ? conversation?.name || 'Group DM'
    : otherMembers[0]?.profile?.full_name || 'Direct Message';

  const isOtherOnline =
    !isGroup && otherMembers.length > 0 && isOnline(otherMembers[0]?.presence);
  const otherPresence = !isGroup && otherMembers.length > 0 ? otherMembers[0]?.presence : null;

  const sortedMessages = messages;
  const messageIds = useMemo(() => sortedMessages.map((m) => m.id), [sortedMessages]);

  const [receipts, setReceipts] = useState<Record<string, ReceiptStatus>>({});

  useEffect(() => {
    if (!user?.id || !messageIds.length) return;
    const ownMessageIds = sortedMessages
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
    queryKey: ['dm-reactions', conversationId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => channelService.getReactions(messageIds),
  });

  const { data: attachmentsMap = {} } = useQuery({
    queryKey: ['dm-attachments', conversationId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => attachmentService.getAttachmentsForMessages(messageIds),
  });

  const { data: replyCounts = {} } = useQuery({
    queryKey: ['thread-reply-counts', conversationId, messageIds.join(',')],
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

  useEffect(() => {
    if (nearBottom) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, nearBottom]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView();
  }, [conversationId]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setNearBottom(distFromBottom < 100);
  }, []);

  const handleSend = async () => {
    const content = composerText.trim();
    if ((!content && pendingFiles.length === 0) || !user?.id || !conversationId) return;
    setSending(true);
    const filesToSend = [...pendingFiles];
    try {
      setComposerText('');
      setPendingFiles([]);
      const text = content || 'Shared an attachment';
      const type =
        filesToSend.length > 0
          ? filesToSend[0].type.startsWith('image/')
            ? 'image'
            : 'file'
          : 'text';
      const msg = await dmService.sendDM(conversationId, user.id, text, type);
      if (text) {
        insertMentions(msg.id, text, { conversationId }).catch(console.error);
      }
      if (filesToSend.length > 0) {
        const wsId = workspaceId || conversation?.workspace_id || 'workspace';
        await Promise.all(
          filesToSend.map((f) => attachmentService.uploadForMessage(wsId, msg.id, f))
        );
        void queryClient.invalidateQueries({ queryKey: ['dm-attachments', conversationId] });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send message');
      setComposerText(content);
      setPendingFiles(filesToSend);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  useEffect(() => {
    const handleGlobalEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (threadParent) setThreadParent(null);
        if (membersOpen) setMembersOpen(false);
        if (editingMsg) setEditingMsg(null);
      }
    };
    window.addEventListener('keydown', handleGlobalEsc);
    return () => window.removeEventListener('keydown', handleGlobalEsc);
  }, [threadParent, membersOpen, editingMsg]);

  const handleReact = async (messageId: string, emoji: string, hasReacted?: boolean) => {
    if (!user?.id) return;
    try {
      if (hasReacted) {
        await dmService.removeReaction(messageId, user.id, emoji);
      } else {
        await dmService.addReaction(messageId, user.id, emoji);
      }
      void queryClient.invalidateQueries({ queryKey: ['dm-reactions', conversationId] });
    } catch {
      toast.error('Failed to update reaction');
    }
  };

  const handleEdit = (msg: MessageWithSender) => {
    setEditingMsg(msg);
    setEditText(msg.content);
  };

  const handleEditSave = async () => {
    if (!editingMsg) return;
    try {
      await dmService.editMessage(editingMsg.id, editText.trim());
      setEditingMsg(null);
      setEditText('');
    } catch {
      toast.error('Failed to edit message');
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      await dmService.deleteMessage(messageId);
    } catch {
      toast.error('Failed to delete message');
    }
  };

  const handleStartCall = async () => {
    const wsId = workspaceId || conversation?.workspace_id;
    if (!wsId || !user) return;
    try {
      const mtg = await meetingService.createMeeting({
        workspaceId: wsId,
        hostId: user.id,
        title: `Call with ${headerName}`,
        type: 'video',
        instant: true,
      });
      const info = await meetingService.joinMeetingRoom(mtg.id, user.id);
      setJoinInfo(info);
      setActiveMeeting(mtg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start call');
    }
  };

  if (!conversationId) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        Select a conversation
      </div>
    );
  }

  if (!convLoading && (convError || !conversation)) {
    return (
      <EntityNotFound
        entityName="Direct Message"
        description="This conversation could not be found or you do not have permission to view it."
        backUrl={`/w/${workspaceId || 'default'}`}
      />
    );
  }

  return (
    <div className="flex flex-col h-full max-h-full overflow-hidden">
      {/* Header */}
      <div className="h-14 border-b border-border bg-card px-4 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-20 shadow-xs">
        <div className="flex items-center gap-3">
          {isGroup ? (
            <div className="relative h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center font-semibold text-sm text-primary shrink-0">
              {getInitials(conversation?.name)}
            </div>
          ) : (
            <div className="relative shrink-0">
              <Avatar className="h-9 w-9">
                <AvatarImage src={otherMembers[0]?.profile?.avatar_url || ''} />
                <AvatarFallback className="text-xs">
                  {getInitials(otherMembers[0]?.profile?.full_name)}
                </AvatarFallback>
              </Avatar>
              <span
                className={cn(
                  'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background',
                  statusDotClass(otherPresence)
                )}
              />
            </div>
          )}
          <div>
            <div className="font-semibold text-sm">{headerName}</div>
            {isGroup ? (
              <button
                type="button"
                className="text-xs text-muted-foreground hover:underline"
                onClick={() => setMembersOpen(true)}
              >
                {members.length} members
              </button>
            ) : (
              <div className="text-xs text-muted-foreground">
                {isOtherOnline ? 'Online' : 'Offline'}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs"
            onClick={() => void handleStartCall()}
          >
            <Phone className="h-4 w-4" />
            <span className="hidden sm:inline">Start a call</span>
          </Button>
          {isGroup && (
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => setMembersOpen(true)}
            >
              <Users className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Message list */}
      <div className="flex-1 min-h-0 overflow-hidden relative">
        <div className="h-full overflow-y-auto overscroll-contain" onScroll={handleScroll}>
          {isLoading ? (
            <div className="p-4 space-y-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-3 w-64" />
                  </div>
                </div>
              ))}
            </div>
          ) : sortedMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
              {isGroup ? (
                <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-3 text-xl">
                  {getInitials(conversation?.name)}
                </div>
              ) : (
                <Avatar className="h-14 w-14 mb-3">
                  <AvatarImage src={otherMembers[0]?.profile?.avatar_url || ''} />
                  <AvatarFallback>{getInitials(otherMembers[0]?.profile?.full_name)}</AvatarFallback>
                </Avatar>
              )}
              <h3 className="font-semibold text-lg">{headerName}</h3>
              <p className="text-sm text-muted-foreground mt-1">
                {isGroup
                  ? 'This is the beginning of this group conversation.'
                  : `This is the beginning of your direct message history with ${headerName}.`}
              </p>
            </div>
          ) : (
            <div className="pb-4">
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
              {sortedMessages.map((msg, idx) => {
                const prev = idx > 0 ? sortedMessages[idx - 1] : null;
                const showDateSep =
                  !prev ||
                  new Date(msg.created_at).toDateString() !==
                    new Date(prev.created_at).toDateString();

                return (
                  <React.Fragment key={msg.id}>
                    {showDateSep && (
                      <div className="flex items-center gap-3 px-4 py-3">
                        <Separator className="flex-1" />
                        <span className="text-xs text-muted-foreground font-medium shrink-0">
                          {formatDateSeparator(msg.created_at)}
                        </span>
                        <Separator className="flex-1" />
                      </div>
                    )}
                    {editingMsg?.id === msg.id ? (
                      <div className="px-4 py-1">
                        <Textarea
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="min-h-[60px] text-sm resize-none"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              void handleEditSave();
                            }
                            if (e.key === 'Escape') {
                              setEditingMsg(null);
                            }
                          }}
                          autoFocus
                        />
                        <div className="flex gap-2 mt-1">
                          <Button
                            size="sm"
                            onClick={() => void handleEditSave()}
                            className="h-7 text-xs gap-1"
                          >
                            <Check className="h-3 w-3" /> Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingMsg(null)}
                            className="h-7 text-xs gap-1"
                          >
                            <X className="h-3 w-3" /> Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <MessageRow
                        msg={msg}
                        prevMsg={prev}
                        currentUserId={user?.id || ''}
                        receiptStatus={receipts[msg.id]}
                        reactions={reactionsByMessage[msg.id]}
                        attachments={attachmentsMap[msg.id]}
                        replyCount={replyCounts[msg.id] ?? 0}
                        onReact={(id, emoji, mine) => void handleReact(id, emoji, mine)}
                        onReply={(m) => setThreadParent(m)}
                        onEdit={handleEdit}
                        onDelete={(id) => void handleDelete(id)}
                      />
                    )}
                  </React.Fragment>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="px-2.5 sm:px-4 py-2 sm:py-2.5 border-t border-border bg-card shrink-0 sticky bottom-0 z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-xs">
        {typingText && (
          <p className="text-xs text-muted-foreground italic mb-1 px-1">{typingText}</p>
        )}
        <div className="rounded-lg border border-input bg-background overflow-hidden">
          <PendingAttachmentsBar
            files={pendingFiles}
            onRemove={(idx) => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
          />
          <div className="flex items-end gap-2 px-3 py-2">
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => fileInputRef.current?.click()}
              title="Attach file"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <Textarea
              placeholder={`Message ${isGroup ? conversation?.name || 'group' : headerName}`}
              value={composerText}
              onChange={(e) => {
                setComposerText(e.target.value);
                notifyTyping();
              }}
              onKeyDown={handleKeyDown}
              className="flex-1 min-h-[36px] max-h-40 border-0 shadow-none resize-none text-sm focus-visible:ring-0 p-0 bg-transparent"
              rows={1}
            />
            <EmojiPicker
              triggerClassName="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
              align="end"
              onSelect={(emoji) => setComposerText((t) => t + emoji)}
            />
            <Button
              size="icon"
              className="h-7 w-7 shrink-0"
              disabled={(!composerText.trim() && pendingFiles.length === 0) || sending}
              onClick={() => void handleSend()}
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1 pl-1">
          <kbd className="font-mono">Enter</kbd> to send, <kbd className="font-mono">Shift+Enter</kbd> for newline
        </p>
      </div>

      {/* Members drawer */}
      <Sheet open={membersOpen} onOpenChange={setMembersOpen}>
        <SheetContent side="right" className="w-72 p-0">
          <SheetHeader className="p-4 border-b border-border">
            <SheetTitle className="text-sm">
              {isGroup ? `${members.length} Members` : 'Conversation'}
            </SheetTitle>
          </SheetHeader>
          <ScrollArea className="h-full">
            <div className="p-3 space-y-1">
              {members.map((m) => (
                <div
                  key={m.user_id}
                  className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-muted/50"
                >
                  <div className="relative shrink-0">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={m.profile?.avatar_url || ''} />
                      <AvatarFallback className="text-xs">
                        {getInitials(m.profile?.full_name)}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background',
                        statusDotClass(m.presence)
                      )}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {m.profile?.full_name || 'Unknown'}
                      {m.user_id === user?.id && (
                        <span className="text-muted-foreground font-normal ml-1">(you)</span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground capitalize">
                      {m.presence?.status || 'offline'}
                    </div>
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
