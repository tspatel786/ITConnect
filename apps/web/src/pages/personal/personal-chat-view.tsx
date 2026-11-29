import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isYesterday } from 'date-fns';
import {
  Paperclip,
  Send,
  ShieldAlert,
  Ban,
  MoreVertical,
  Reply,
  Trash2,
  ChevronLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { useTypingIndicator } from '@/hooks/use-typing-indicator';
import { personalChatService, type PersonalMessageWithSender } from '@/services/personal-chat.service';
import { channelService } from '@/services/channel.service';
import { attachmentService } from '@/services/attachment.service';
import { EmojiPicker } from '@/components/chat/emoji-picker';
import { AttachmentList, PendingAttachmentsBar } from '@/components/chat/attachment-list';
import { ReactionBar } from '@/components/chat/reaction-bar';
import { ThreadDrawer, type ThreadParentMessage } from '@/components/chat/thread-drawer';
import { MessageTick } from '@/components/ui/message-tick';
import {
  getReceiptsForMessages,
  subscribeToReceipts,
  insertMentions,
  type ReceiptStatus,
} from '@/services/message-receipts.service';
import type { MessageReaction } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export function PersonalChatView() {
  const { chatId } = useParams<{ chatId: string }>();
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [text, setText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [threadParent, setThreadParent] = useState<ThreadParentMessage | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingText, notifyTyping } = useTypingIndicator(
    chatId ? `personal-${chatId}` : undefined,
    user?.id,
    profile?.full_name || 'User'
  );

  const { data: chats = [] } = useQuery({
    queryKey: ['personal-chats', user?.id],
    enabled: !!user?.id,
    queryFn: () => personalChatService.getMyPersonalChats(user!.id),
  });

  const activeChat = chats.find((c) => c.id === chatId);
  const title = activeChat?.is_group
    ? activeChat.name || 'Personal Group'
    : activeChat?.other_user?.full_name || 'Personal Chat';

  const { data: rawMessages = [], isLoading } = useQuery({
    queryKey: ['personal-messages', chatId],
    enabled: !!chatId,
    queryFn: () => personalChatService.getMessages(chatId!),
  });

  useEffect(() => {
    if (!chatId || !user?.id) return;
    void personalChatService.markRead(chatId, user.id);
    const sub = personalChatService.subscribeToPersonalChat(chatId, () => {
      void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
      void personalChatService.markRead(chatId, user.id);
    });
    return () => {
      void supabase.removeChannel(sub);
    };
  }, [chatId, user?.id, queryClient]);

  const messages = useMemo(() => [...rawMessages].reverse(), [rawMessages]);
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
    queryKey: ['personal-reactions', chatId, messageIds.join(',')],
    enabled: messageIds.length > 0,
    queryFn: () => channelService.getReactions(messageIds),
  });

  const { data: attachmentsMap = {} } = useQuery({
    queryKey: ['personal-attachments', chatId, messageIds.join(',')],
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
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async () => {
    if ((!text.trim() && pendingFiles.length === 0) || !chatId || !user?.id || sending) return;
    setSending(true);
    const filesToSend = [...pendingFiles];
    const body = text.trim() || 'Shared an attachment';
    try {
      setText('');
      setPendingFiles([]);
      const type =
        filesToSend.length > 0
          ? filesToSend[0].type.startsWith('image/')
            ? 'image'
            : 'file'
          : 'text';
      const msg = await personalChatService.sendMessage(chatId, user.id, body, type);
      if (body) {
        insertMentions(msg.id, body, { personalChatId: chatId }).catch(console.error);
      }
      if (filesToSend.length > 0) {
        await Promise.all(
          filesToSend.map((f) => attachmentService.uploadForMessage(`personal-${chatId}`, msg.id, f))
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send');
      setText(body);
      setPendingFiles(filesToSend);
    } finally {
      setSending(false);
    }
  };

  const handleBlock = async () => {
    if (!user?.id || !activeChat?.other_user?.id) return;
    try {
      await personalChatService.blockUser(user.id, activeChat.other_user.id);
      toast.success(`${title} has been blocked.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to block user');
    }
  };

  const handleReport = async () => {
    if (!user?.id || !activeChat?.other_user?.id) return;
    try {
      await personalChatService.reportUser(user.id, activeChat.other_user.id, 'Reported from chat');
      toast.success('Report submitted. Thank you for keeping ITConnect safe.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to report user');
    }
  };

  const formatDateLabel = (iso: string) => {
    const d = new Date(iso);
    if (isToday(d)) return 'Today';
    if (isYesterday(d)) return 'Yesterday';
    return format(d, 'MMMM d, yyyy');
  };

  if (!chatId) return null;

  return (
    <div className="flex flex-col h-full">
      <header className="h-14 border-b border-border bg-card px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/personal"
            className="md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-md hover:bg-accent shrink-0"
            title="Back to chats"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <Avatar className="h-9 w-9">
            <AvatarImage src={activeChat?.other_user?.avatar_url || ''} />
            <AvatarFallback className="text-xs">
              {title.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{title}</p>
            <p className="text-[11px] text-muted-foreground truncate">
              {activeChat?.other_user?.phone || activeChat?.other_user?.username || 'Personal chat'}
            </p>
          </div>
        </div>

        {!activeChat?.is_group && activeChat?.other_user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void handleBlock()} className="text-destructive">
                <Ban className="h-4 w-4 mr-2" />
                Block User
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleReport()}>
                <ShieldAlert className="h-4 w-4 mr-2" />
                Report User
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-12 w-1/2 ml-auto" />
            <Skeleton className="h-12 w-2/3" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6">
            <p className="text-sm font-semibold">Say hello to {title}!</p>
            <p className="text-xs text-muted-foreground mt-1">
              Your personal messages are isolated from company workspaces.
            </p>
          </div>
        ) : (
          messages.map((msg: PersonalMessageWithSender, idx) => {
            const prev = idx > 0 ? messages[idx - 1] : null;
            const showDate =
              !prev ||
              new Date(msg.created_at).toDateString() !== new Date(prev.created_at).toDateString();
            const isMe = msg.sender_id === user?.id;

            return (
              <React.Fragment key={msg.id}>
                {showDate && (
                  <div className="flex justify-center py-2">
                    <span className="rounded-full bg-muted px-3 py-0.5 text-[11px] text-muted-foreground">
                      {formatDateLabel(msg.created_at)}
                    </span>
                  </div>
                )}
                <div className={cn('group flex flex-col max-w-[78%]', isMe ? 'ml-auto items-end' : 'items-start')}>
                  <div
                    className={cn(
                      'rounded-2xl px-3.5 py-2 text-sm shadow-xs',
                      isMe
                        ? 'bg-primary text-primary-foreground rounded-br-sm'
                        : 'bg-card border border-border rounded-bl-sm'
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                    <AttachmentList attachments={attachmentsMap[msg.id]} />
                    <div className={cn('text-[10px] mt-1 flex items-center gap-1', isMe ? 'text-primary-foreground/75 justify-end' : 'text-muted-foreground')}>
                      <span>{format(new Date(msg.created_at), 'h:mm a')}</span>
                      {isMe && <MessageTick status={receipts[msg.id] || 'sent'} />}
                    </div>
                  </div>
                  <ReactionBar
                    reactions={reactionsByMessage[msg.id]}
                    currentUserId={user?.id || ''}
                    onToggleReaction={async (emoji, mine) => {
                      if (!user) return;
                      if (mine) await channelService.removeReaction(msg.id, user.id, emoji);
                      else await channelService.addReaction(msg.id, user.id, emoji);
                      void queryClient.invalidateQueries({ queryKey: ['personal-reactions', chatId] });
                    }}
                  />
                  <div className="hidden group-hover:flex items-center gap-1 mt-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => setThreadParent(msg)}
                      title="Reply"
                    >
                      <Reply className="h-3 w-3" />
                    </Button>
                    {isMe && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive"
                        onClick={async () => {
                          await supabase.from('messages').update({ is_deleted: true }).eq('id', msg.id);
                          void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
                        }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="px-4 py-3 border-t border-border bg-card shrink-0">
        {typingText && <p className="text-xs text-muted-foreground italic mb-1">{typingText}</p>}
        <div className="rounded-lg border border-input bg-background overflow-hidden">
          <PendingAttachmentsBar
            files={pendingFiles}
            onRemove={(idx) => setPendingFiles((p) => p.filter((_, i) => i !== idx))}
          />
          <div className="flex items-end gap-2 px-3 py-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                setPendingFiles((p) => [...p, ...Array.from(e.target.files || [])]);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-muted-foreground"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <Textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                notifyTyping();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Type a message..."
              className="flex-1 min-h-[36px] max-h-36 border-0 shadow-none resize-none text-sm focus-visible:ring-0 p-0 bg-transparent"
              rows={1}
            />
            <EmojiPicker onSelect={(emoji) => setText((t) => t + emoji)} align="end" />
            <Button
              size="icon"
              className="h-8 w-8 shrink-0"
              disabled={(!text.trim() && pendingFiles.length === 0) || sending}
              onClick={() => void handleSend()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <ThreadDrawer parentMessage={threadParent} onClose={() => setThreadParent(null)} />
    </div>
  );
}
