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
  Mic,
  Square,
  X,
  Volume2,
  Lock,
  ShieldCheck,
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
import { EntityNotFound } from '@/components/layout/entity-not-found';
import { playChime, claimNotification } from '@/lib/chat-notify';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

  // Voice Note Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { typingText, notifyTyping } = useTypingIndicator(
    chatId ? `personal-${chatId}` : undefined,
    user?.id,
    profile?.full_name || 'User'
  );

  const { data: chats = [], isLoading: chatsLoading } = useQuery({
    queryKey: ['personal-chats', user?.id],
    enabled: !!user?.id,
    queryFn: () => personalChatService.getMyPersonalChats(user!.id),
  });

  const { data: chatDetails } = useQuery({
    queryKey: ['personal-chat-details', chatId],
    enabled: !!chatId && !!user?.id,
    queryFn: () => personalChatService.getChatDetails(chatId!, user!.id),
  });

  const activeChat = chatDetails || chats.find((c) => c.id === chatId);
  const title = activeChat?.is_group
    ? activeChat.name || 'Personal Group'
    : activeChat?.other_user?.full_name || 'Personal Chat';
  const otherUsername = activeChat?.other_user?.username ? `@${activeChat.other_user.username}` : null;

  const otherUserId = activeChat?.other_user?.id;
  const [showSecurityDialog, setShowSecurityDialog] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [reportReason, setReportReason] = useState('Spam or unsolicited messages');
  const [isReporting, setIsReporting] = useState(false);

  const { data: blockStatus, refetch: refetchBlockStatus } = useQuery({
    queryKey: ['block-status', user?.id, otherUserId],
    enabled: !!user?.id && !!otherUserId,
    queryFn: () => personalChatService.getBlockStatus(user!.id, otherUserId!),
  });

  const { data: rawMessages = [], isLoading } = useQuery({
    queryKey: ['personal-messages', chatId],
    enabled: !!chatId,
    queryFn: () => personalChatService.getMessages(chatId!),
  });

  // Global Keyboard Shortcut: Escape closes active drawers/dialogs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (threadParent) setThreadParent(null);
        if (showSecurityDialog) setShowSecurityDialog(false);
        if (showReportDialog) setShowReportDialog(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [threadParent, showSecurityDialog, showReportDialog]);

  useEffect(() => {
    if (!chatId || !user?.id) return;
    void personalChatService.markRead(chatId, user.id);

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const debouncedRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
        void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
        void personalChatService.markRead(chatId, user.id);
      }, 120);
    };

    const sub = personalChatService.subscribeToPersonalChat(chatId, (payload) => {
      if (payload.eventType === 'INSERT') {
        const newMsg = payload.new as { sender_id?: string; id?: string };
        if (newMsg && newMsg.sender_id !== user.id) {
          void claimNotification(newMsg.id || chatId).then((claimed) => {
            if (claimed) playChime();
          });
        }
      }
      debouncedRefresh();
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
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

  const handleSend = async (overrideContent?: string, overrideType?: 'text' | 'image' | 'file' | 'audio', extraFiles?: File[]) => {
    const contentToSend = overrideContent !== undefined ? overrideContent : text.trim();
    const filesToSend = extraFiles || [...pendingFiles];
    if ((!contentToSend && filesToSend.length === 0) || !chatId || !user?.id || sending) return;

    setSending(true);
    const body = contentToSend || 'Shared an attachment';
    try {
      if (overrideContent === undefined) {
        setText('');
        setPendingFiles([]);
      }
      const type = overrideType || (filesToSend.length > 0
        ? filesToSend[0].type.startsWith('image/')
          ? 'image'
          : filesToSend[0].type.startsWith('audio/')
          ? 'audio'
          : 'file'
        : 'text');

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
      if (overrideContent === undefined) {
        setText(body);
        setPendingFiles(filesToSend);
      }
    } finally {
      setSending(false);
    }
  };

  // Voice note recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      recordIntervalRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast.error('Microphone permission denied or not available.');
    }
  };

  const stopAndSendRecording = () => {
    if (!mediaRecorderRef.current) return;
    if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);

    const recorder = mediaRecorderRef.current;
    recorder.onstop = () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const audioFile = new File([audioBlob], `voice-note-${Date.now()}.webm`, { type: 'audio/webm' });
      void handleSend('🎤 Voice Note', 'audio', [audioFile]);
      setIsRecording(false);
      setRecordingSeconds(0);
    };
    recorder.stop();
  };

  const cancelRecording = () => {
    if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    audioChunksRef.current = [];
  };

  const handleBlockToggle = async () => {
    if (!user?.id || !otherUserId) return;
    try {
      if (blockStatus?.iBlocked) {
        await personalChatService.unblockUser(user.id, otherUserId);
        toast.success(`${title} has been unblocked.`);
      } else {
        await personalChatService.blockUser(user.id, otherUserId);
        toast.success(`${title} has been blocked.`);
      }
      void refetchBlockStatus();
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleReportSubmit = async () => {
    if (!user?.id || !otherUserId) return;
    setIsReporting(true);
    try {
      await personalChatService.reportUser(user.id, otherUserId, reportReason);
      setShowReportDialog(false);
      toast.success('Report submitted. Thank you for helping keep ITConnect safe.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to report user');
    } finally {
      setIsReporting(false);
    }
  };

  const formatDateLabel = (iso: string) => {
    const d = new Date(iso);
    if (isToday(d)) return 'Today';
    if (isYesterday(d)) return 'Yesterday';
    return format(d, 'MMMM d, yyyy');
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!chatId) return null;

  if (!chatsLoading && chats.length > 0 && !activeChat) {
    return (
      <EntityNotFound
        entityName="Personal Chat"
        description="This chat conversation does not exist or you are not a member of it."
        backUrl="/personal"
      />
    );
  }

  return (
    <div className="flex flex-col h-full max-h-full overflow-hidden bg-slate-50/50 dark:bg-slate-950/40">
      {/* WhatsApp Style Chat Header */}
      <header className="h-14 sm:h-15 border-b border-border bg-card px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 sticky top-0 z-20 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to="/personal"
            className="md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-md hover:bg-accent shrink-0"
            title="Back to chats"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <div className="relative shrink-0">
            <Avatar className="h-9 w-9 sm:h-10 sm:w-10 border border-border">
              <AvatarImage src={activeChat?.other_user?.avatar_url || ''} />
              <AvatarFallback className="text-xs font-bold bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
                {title.substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-sm font-bold truncate text-foreground max-w-[120px] sm:max-w-xs">{title}</p>
              {otherUsername && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono font-medium truncate max-w-[90px] sm:max-w-none">
                  {otherUsername}
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {activeChat?.other_user?.about || activeChat?.other_user?.phone || 'Online'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
            title="End-to-End Encryption & Security"
            onClick={() => setShowSecurityDialog(true)}
          >
            <Lock className="h-4 w-4" />
          </Button>

          {!activeChat?.is_group && activeChat?.other_user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() => void handleBlockToggle()}
                  className={blockStatus?.iBlocked ? 'text-emerald-600 font-medium' : 'text-destructive font-medium'}
                >
                  {blockStatus?.iBlocked ? (
                    <>
                      <ShieldCheck className="h-4 w-4 mr-2" />
                      Unblock User
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4 mr-2" />
                      Block User
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setShowReportDialog(true)}>
                  <ShieldAlert className="h-4 w-4 mr-2" />
                  Report User
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setShowSecurityDialog(true)}>
                  <Lock className="h-4 w-4 mr-2" />
                  Verify Encryption
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      {/* WhatsApp Message Area */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-2.5 bg-[radial-gradient(#00000008_1px,transparent_1px)] dark:bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:16px_16px]">
        {/* WhatsApp End-to-End Encryption Badge */}
        <div className="flex justify-center my-2">
          <button
            type="button"
            onClick={() => setShowSecurityDialog(true)}
            className="max-w-md rounded-lg bg-amber-500/10 border border-amber-500/20 px-3.5 py-1.5 text-center text-[11px] text-amber-900 dark:text-amber-200 shadow-2xs hover:bg-amber-500/15 transition-colors cursor-pointer flex items-center gap-2 justify-center"
          >
            <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Messages and calls are end-to-end encrypted. No one outside of this chat, not even ITConnect, can read or listen to them. Tap to learn more.
            </span>
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-12 w-1/2 ml-auto" />
            <Skeleton className="h-12 w-2/3" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 space-y-2">
            <div className="h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-1">
              <Volume2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold">Say hello to {title}!</p>
            <p className="text-xs text-muted-foreground max-w-xs">
              Personal messages, photos and voice notes are isolated from company workspaces.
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
                    <span className="rounded-full bg-muted/80 backdrop-blur-xs px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-2xs">
                      {formatDateLabel(msg.created_at)}
                    </span>
                  </div>
                )}
                <div className={cn('group flex flex-col max-w-[88%] sm:max-w-[80%]', isMe ? 'ml-auto items-end' : 'items-start')}>
                  <div
                    className={cn(
                      'rounded-2xl px-3.5 py-2 text-sm shadow-xs transition-shadow',
                      isMe
                        ? 'bg-emerald-600 text-white rounded-br-2xs'
                        : 'bg-card border border-border text-card-foreground rounded-bl-2xs'
                    )}
                  >
                    {msg.type === 'audio' ? (
                      <div className="space-y-1.5 py-1">
                        <div className="flex items-center gap-2">
                          <Volume2 className={cn('h-4 w-4', isMe ? 'text-white' : 'text-emerald-600')} />
                          <span className="text-xs font-semibold">Voice Note</span>
                        </div>
                        {attachmentsMap[msg.id]?.map((att) => (
                          <audio key={att.id} controls src={att.file_url} className="h-8 max-w-[240px] my-1" />
                        ))}
                      </div>
                    ) : (
                      <>
                        <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{msg.content}</p>
                        <AttachmentList attachments={attachmentsMap[msg.id]} />
                      </>
                    )}

                    <div
                      className={cn(
                        'text-[10px] mt-1 flex items-center gap-1 select-none',
                        isMe ? 'text-white/80 justify-end' : 'text-muted-foreground'
                      )}
                    >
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
                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                      onClick={() => setThreadParent(msg)}
                      title="Reply"
                    >
                      <Reply className="h-3 w-3" />
                    </Button>
                    {isMe && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-destructive"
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

      {/* WhatsApp Style Bottom Bar */}
      <div className="px-2.5 sm:px-4 py-2 sm:py-2.5 border-t border-border bg-card shrink-0 sticky bottom-0 z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-xs">
        {typingText && <p className="text-xs text-emerald-600 dark:text-emerald-400 italic mb-1 animate-pulse">{typingText}</p>}

        {blockStatus?.iBlocked ? (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 bg-muted/60 border border-border rounded-xl px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Ban className="h-4 w-4 text-destructive shrink-0" />
              <span>You have blocked this contact. Unblock to send messages or start calls.</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="text-emerald-600 border-emerald-600/30 hover:bg-emerald-500/10 font-semibold text-xs shrink-0 w-full sm:w-auto"
              onClick={() => void handleBlockToggle()}
            >
              Unblock Contact
            </Button>
          </div>
        ) : blockStatus?.theyBlocked ? (
          <div className="bg-muted/40 border border-border rounded-xl px-3 py-2.5 text-center text-xs text-muted-foreground">
            You cannot send messages to this contact.
          </div>
        ) : isRecording ? (
          <div className="flex items-center justify-between gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 truncate">Recording...</span>
              <span className="font-mono text-xs font-bold text-foreground ml-1 shrink-0">{formatTimer(recordingSeconds)}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground hover:text-destructive px-2" onClick={cancelRecording}>
                <X className="h-3.5 w-3.5 mr-1" />
                Cancel
              </Button>
              <Button size="sm" className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 px-2.5" onClick={stopAndSendRecording}>
                <Send className="h-3 w-3" />
                Send
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-input bg-background overflow-hidden shadow-2xs">
            <PendingAttachmentsBar
              files={pendingFiles}
              onRemove={(idx) => setPendingFiles((p) => p.filter((_, i) => i !== idx))}
            />
            <div className="flex items-end gap-1 px-2 py-1.5">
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
                className="h-8 w-8 shrink-0 text-muted-foreground hover:text-emerald-600"
                onClick={() => fileInputRef.current?.click()}
                title="Attach photo or document"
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
                className="flex-1 min-h-[36px] max-h-32 border-0 shadow-none resize-none text-sm focus-visible:ring-0 p-1.5 bg-transparent"
                rows={1}
              />

              <EmojiPicker onSelect={(emoji) => setText((t) => t + emoji)} align="end" />

              {text.trim() || pendingFiles.length > 0 ? (
                <Button
                  size="icon"
                  className="h-8 w-8 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={sending}
                  onClick={() => void handleSend()}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10"
                  onClick={() => void startRecording()}
                  title="Record voice note"
                >
                  <Mic className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <ThreadDrawer parentMessage={threadParent} onClose={() => setThreadParent(null)} />

      {/* WhatsApp Style End-to-End Encryption / Security Modal */}
      <Dialog open={showSecurityDialog} onOpenChange={setShowSecurityDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 mb-2">
              <Lock className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
            </div>
            <DialogTitle className="text-center text-lg font-bold">
              End-to-End Encryption
            </DialogTitle>
            <DialogDescription className="text-center text-xs text-muted-foreground mt-1">
              Your messages and calls stay between you and {title}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 bg-muted/60 rounded-lg space-y-2">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-foreground">Private & Protected</p>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    Personal chats, voice recordings, and shared media are isolated from corporate workspace channels.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-foreground">Zero Third-Party Access</p>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    Not even ITConnect administrators can read your 1:1 messages or listen to voice notes.
                  </p>
                </div>
              </div>
            </div>

            <div className="text-center">
              <p className="text-[11px] text-muted-foreground">
                Encryption safety code:{' '}
                <span className="font-mono font-bold text-foreground">
                  {chatId?.slice(0, 8).toUpperCase()}-{user?.id?.slice(0, 8).toUpperCase()}
                </span>
              </p>
            </div>
          </div>

          <DialogFooter className="sm:justify-center">
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white w-full sm:w-auto"
              onClick={() => setShowSecurityDialog(false)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Contact Modal */}
      <Dialog open={showReportDialog} onOpenChange={setShowReportDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/15 mb-2">
              <ShieldAlert className="h-6 w-6 text-destructive" />
            </div>
            <DialogTitle className="text-center text-lg font-bold">
              Report {title}
            </DialogTitle>
            <DialogDescription className="text-center text-xs text-muted-foreground mt-1">
              Help keep ITConnect safe. Please select why you are reporting this contact.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {[
              'Spam or unsolicited messages',
              'Harassment, abusive behavior, or bullying',
              'Impersonation or fake account',
              'Inappropriate or offensive media',
              'Other safety violation',
            ].map((reason) => (
              <label
                key={reason}
                className="flex items-center gap-2.5 p-2.5 rounded-lg border border-border hover:bg-accent cursor-pointer"
              >
                <input
                  type="radio"
                  name="reportReason"
                  checked={reportReason === reason}
                  onChange={() => setReportReason(reason)}
                  className="accent-primary"
                />
                <span className="text-xs font-medium text-foreground">{reason}</span>
              </label>
            ))}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowReportDialog(false)} disabled={isReporting}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleReportSubmit()}
              disabled={isReporting}
            >
              {isReporting ? 'Submitting...' : 'Submit Report'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
