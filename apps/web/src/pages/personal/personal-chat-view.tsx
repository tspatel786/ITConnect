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
  Copy,
  Pencil,
  Check,
  Image as ImageIcon,
  FileText,
  Music,
  Phone,
  Video,
  Search,
  Pin,
  Star,
  Timer,
  VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { isOnline } from '@/hooks/use-presence';
import { useTypingIndicator } from '@/hooks/use-typing-indicator';
import { personalChatService, type PersonalMessageWithSender } from '@/services/personal-chat.service';
import { channelService } from '@/services/channel.service';
import { attachmentService } from '@/services/attachment.service';
import { EmojiPicker } from '@/components/chat/emoji-picker';
import { AttachmentList, PendingAttachmentsBar } from '@/components/chat/attachment-list';
import { ReactionBar } from '@/components/chat/reaction-bar';
import { ThreadDrawer, type ThreadParentMessage } from '@/components/chat/thread-drawer';
import { WhatsAppDeleteModal } from '@/components/chat/whatsapp-delete-modal';
import { WhatsAppCallModal } from '@/components/chat/whatsapp-call-modal';
import { WhatsAppContactInfoDrawer } from '@/components/chat/whatsapp-contact-info-drawer';
import { PinnedMessagesDialog } from '@/components/chat/pinned-messages-dialog';
import { callSignalingService } from '@/services/call-signaling.service';
import { MessageTick } from '@/components/ui/message-tick';
import { EntityNotFound } from '@/components/layout/entity-not-found';
import { playChime, claimNotification } from '@/lib/chat-notify';
import {
  getReceiptsForMessages,
  subscribeToReceipts,
  insertMentions,
  pinMessage,
  starMessage,
  type ReceiptStatus,
} from '@/services/message-receipts.service';
import type { MessageReaction } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  const [replyTo, setReplyTo] = useState<PersonalMessageWithSender | null>(null);
  const [editingMsg, setEditingMsg] = useState<PersonalMessageWithSender | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Voice Note Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageVideoInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const [deleteTargetMsg, setDeleteTargetMsg] = useState<PersonalMessageWithSender | null>(null);
  const [deletedForMeIds, setDeletedForMeIds] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem(`itconnect_deleted_for_me_${user?.id || 'guest'}`);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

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

  // WhatsApp Calls & Info Drawer & In-chat Search & Pinned
  const [activeCall, setActiveCall] = useState<'audio' | 'video' | null>(null);
  const [currentCallId, setCurrentCallId] = useState<string | null>(null);
  const [outgoingCallPayload, setOutgoingCallPayload] = useState<import('@/services/call-signaling.service').CallSignalPayload | null>(null);
  const [showContactDrawer, setShowContactDrawer] = useState(false);
  const [showPinnedDialog, setShowPinnedDialog] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleStartCall = (type: 'audio' | 'video') => {
    if (!user?.id || !otherUserId) {
      toast.error('Unable to initiate call: contact not available');
      return;
    }
    const newCallId = crypto.randomUUID();
    const signalPayload = {
      callId: newCallId,
      callerId: user.id,
      callerName: profile?.full_name || user.email?.split('@')[0] || 'User',
      callerAvatar: profile?.avatar_url,
      targetUserId: otherUserId,
      callType: type,
      chatId: chatId,
      timestamp: Date.now(),
    };
    setCurrentCallId(newCallId);
    setActiveCall(type);
    setOutgoingCallPayload(signalPayload);

    void callSignalingService.sendIncomingCall(signalPayload);
  };

  const { data: blockStatus, refetch: refetchBlockStatus } = useQuery({
    queryKey: ['block-status', user?.id, otherUserId],
    enabled: !!user?.id && !!otherUserId,
    queryFn: () => personalChatService.getBlockStatus(user!.id, otherUserId!),
  });

  const [presenceData, setPresenceData] = useState<{ status: string | null; last_seen_at: string | null }>({
    status: null,
    last_seen_at: activeChat?.other_user?.last_seen_at || null,
  });

  useEffect(() => {
    if (!otherUserId) return;

    supabase
      .from('user_presence')
      .select('status, last_seen_at')
      .eq('user_id', otherUserId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setPresenceData({ status: data.status, last_seen_at: data.last_seen_at });
        }
      });

    const channel = supabase
      .channel(`presence-personal-${otherUserId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_presence', filter: `user_id=eq.${otherUserId}` },
        (payload) => {
          const row = payload.new as { status?: string; last_seen_at?: string };
          if (row) {
            setPresenceData({
              status: row.status || null,
              last_seen_at: row.last_seen_at || null,
            });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [otherUserId]);

  const otherIsOnline = isOnline(presenceData.last_seen_at, presenceData.status);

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

  const messages = useMemo(() => {
    const now = Date.now();
    let list = rawMessages
      .filter((m) => !deletedForMeIds.has(m.id))
      .filter((m) => {
        const exp = (m as unknown as { expires_at?: string | null }).expires_at;
        return !exp || new Date(exp).getTime() > now;
      })
      .reverse();
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((m) => m.content.toLowerCase().includes(q));
    }
    return list;
  }, [rawMessages, deletedForMeIds, searchQuery]);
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
    const rawContent = overrideContent !== undefined ? overrideContent : text.trim();
    const filesToSend = extraFiles || [...pendingFiles];
    if ((!rawContent && filesToSend.length === 0) || !chatId || !user?.id || sending) return;

    // Handle editing existing message
    if (editingMsg && overrideContent === undefined) {
      setSending(true);
      try {
        await supabase
          .from('messages')
          .update({ content: rawContent, is_edited: true, updated_at: new Date().toISOString() })
          .eq('id', editingMsg.id);
        setText('');
        setEditingMsg(null);
        void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
      } catch (err) {
        toast.error('Failed to update message');
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    let body = rawContent || 'Shared an attachment';
    if (replyTo && overrideContent === undefined) {
      const author = replyTo.sender?.full_name || (replyTo.sender_id === user.id ? 'You' : title);
      const cleanQuote = replyTo.content.startsWith('> ') ? replyTo.content.split('\n\n')[1] || replyTo.content : replyTo.content;
      body = `> ${author}: ${cleanQuote.substring(0, 90).replace(/\n/g, ' ')}\n\n${body}`;
    }

    try {
      if (overrideContent === undefined) {
        setText('');
        setPendingFiles([]);
        setReplyTo(null);
      }
      const type = overrideType || (filesToSend.length > 0
        ? filesToSend[0].type.startsWith('image/')
          ? 'image'
          : filesToSend[0].type.startsWith('video/')
          ? 'video'
          : filesToSend[0].type.startsWith('audio/')
          ? 'audio'
          : 'file'
        : 'text');

      const msg = await personalChatService.sendMessage(
        chatId,
        user.id,
        body,
        type,
        activeChat?.disappearing_seconds
      );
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
        setText(rawContent);
        setPendingFiles(filesToSend);
      }
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!user) return;
    const msgReactions = reactionsByMessage[messageId] || [];
    const hasMine = msgReactions.some((r) => r.emoji === emoji && r.user_id === user.id);
    try {
      if (hasMine) {
        await channelService.removeReaction(messageId, user.id, emoji);
      } else {
        await channelService.addReaction(messageId, user.id, emoji);
      }
      void queryClient.invalidateQueries({ queryKey: ['personal-reactions', chatId] });
    } catch {
      toast.error('Failed to update reaction');
    }
  };

  const handleDeleteForEveryone = async (msg: PersonalMessageWithSender) => {
    try {
      await supabase
        .from('messages')
        .update({ is_deleted: true, content: 'This message was deleted' })
        .eq('id', msg.id);

      toast.success('Message deleted for everyone');
      void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user?.id] });
    } catch {
      toast.error('Failed to delete message');
    }
  };

  const handleDeleteForMe = (msg: PersonalMessageWithSender) => {
    const updated = new Set(deletedForMeIds);
    updated.add(msg.id);
    setDeletedForMeIds(updated);
    try {
      localStorage.setItem(
        `itconnect_deleted_for_me_${user?.id || 'guest'}`,
        JSON.stringify(Array.from(updated))
      );
    } catch {
      // ignore
    }
    toast.success('Message deleted for you');
  };

  // Voice note recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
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
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      const audioFile = new File([audioBlob], `voice-note-${Date.now()}.webm`, { type: 'audio/webm' });
      void handleSend('🎤 Voice Note', 'audio', [audioFile]);
      setIsRecording(false);
      setRecordingSeconds(0);
      audioChunksRef.current = [];
    };
    recorder.stop();
  };

  const cancelRecording = () => {
    if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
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

  const handleSetDisappearing = async (seconds: number) => {
    if (!chatId) return;
    try {
      await personalChatService.updateDisappearingTimer(chatId, seconds);
      void queryClient.invalidateQueries({ queryKey: ['personal-chat-details', chatId] });
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user?.id] });
      toast.success(
        seconds === 0
          ? 'Disappearing messages turned off'
          : seconds === 86400
          ? 'Messages will disappear after 24 hours'
          : 'Messages will disappear after 7 days'
      );
    } catch {
      toast.error('Failed to update disappearing messages timer');
    }
  };

  const handleToggleMute = async () => {
    if (!chatId || !user?.id) return;
    const nextMuted = !activeChat?.is_muted;
    try {
      await personalChatService.toggleMuteChat(chatId, user.id, nextMuted);
      void queryClient.invalidateQueries({ queryKey: ['personal-chat-details', chatId] });
      void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
      toast.success(nextMuted ? 'Notifications muted for this chat' : 'Notifications unmuted');
    } catch {
      toast.error('Failed to update mute setting');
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

  const formatLastSeen = (dateStr: string | null | undefined): string => {
    if (!dateStr) return 'Offline';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Offline';
    if (isToday(d)) return `today at ${format(d, 'h:mm a')}`;
    if (isYesterday(d)) return `yesterday at ${format(d, 'h:mm a')}`;
    return `${format(d, 'MMM d')} at ${format(d, 'h:mm a')}`;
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
        <div
          className="flex items-center gap-2 min-w-0 cursor-pointer hover:opacity-90 transition-opacity"
          onClick={() => setShowContactDrawer(true)}
          title="View contact info"
        >
          <Link
            to="/personal"
            className="md:hidden p-1.5 -ml-1 text-muted-foreground hover:text-foreground rounded-md hover:bg-accent shrink-0"
            title="Back to chats"
            onClick={(e) => e.stopPropagation()}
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
            <span
              className={cn(
                'absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-card',
                otherIsOnline ? 'bg-emerald-500' : 'bg-slate-400'
              )}
            />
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
            {typingText ? (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium italic animate-pulse">
                typing...
              </p>
            ) : otherIsOnline ? (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                Online
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground truncate">
                {presenceData.last_seen_at
                  ? `last seen ${formatLastSeen(presenceData.last_seen_at)}`
                  : activeChat?.other_user?.about || 'Available on ITConnect'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {/* Audio Call Button */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
            title="Audio Call"
            onClick={() => handleStartCall('audio')}
          >
            <Phone className="h-4 w-4" />
          </Button>

          {/* Video Call Button */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
            title="Video Call"
            onClick={() => handleStartCall('video')}
          >
            <Video className="h-4 w-4" />
          </Button>

          {/* Search Button */}
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'h-8 w-8 text-muted-foreground hover:text-foreground',
              isSearching && 'text-emerald-600 bg-emerald-500/10'
            )}
            title="Search messages"
            onClick={() => setIsSearching(!isSearching)}
          >
            <Search className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground hidden sm:inline-flex"
            title="Pinned messages"
            onClick={() => setShowPinnedDialog(true)}
          >
            <Pin className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 hidden sm:inline-flex"
            title="End-to-End Encryption & Security"
            onClick={() => setShowSecurityDialog(true)}
          >
            <Lock className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setShowContactDrawer(true)}>
                Contact info
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowPinnedDialog(true)}>
                <Pin className="h-4 w-4 mr-2" />
                Pinned messages
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleToggleMute()}>
                <VolumeX className="h-4 w-4 mr-2" />
                {activeChat?.is_muted ? 'Unmute notifications' : 'Mute notifications'}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  const curr = activeChat?.disappearing_seconds || 0;
                  const next = curr === 0 ? 86400 : curr === 86400 ? 604800 : 0;
                  void handleSetDisappearing(next);
                }}
              >
                <Timer className="h-4 w-4 mr-2" />
                Disappearing:{' '}
                {activeChat?.disappearing_seconds === 86400
                  ? '24h (tap for 7d)'
                  : activeChat?.disappearing_seconds === 604800
                  ? '7d (tap to turn off)'
                  : 'Off (tap for 24h)'}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  const allIds = rawMessages.map((m) => m.id);
                  const updated = new Set([...deletedForMeIds, ...allIds]);
                  setDeletedForMeIds(updated);
                  try {
                    localStorage.setItem(`itconnect_deleted_for_me_${user?.id || 'guest'}`, JSON.stringify(Array.from(updated)));
                  } catch {}
                  toast.success('Chat cleared');
                }}
              >
                Clear chat
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowSecurityDialog(true)}>
                <Lock className="h-4 w-4 mr-2" />
                Encryption
              </DropdownMenuItem>
              {!activeChat?.is_group && activeChat?.other_user && (
                <>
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
                  <DropdownMenuItem onSelect={() => setShowReportDialog(true)} className="text-destructive font-medium">
                    <ShieldAlert className="h-4 w-4 mr-2" />
                    Report User
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* In-chat Message Search Bar */}
      {isSearching && (
        <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-card shrink-0 animate-in slide-in-from-top-2 duration-150">
          <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this chat..."
            className="h-7 text-xs border-0 shadow-none focus-visible:ring-0 bg-transparent flex-1"
            autoFocus
          />
          {searchQuery && (
            <span className="text-[10px] text-muted-foreground shrink-0">
              {messages.length} {messages.length === 1 ? 'match' : 'matches'}
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => {
              setIsSearching(false);
              setSearchQuery('');
            }}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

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

            let quoteAuthor: string | null = null;
            let quoteBody: string | null = null;
            let displayContent = msg.content;

            if (msg.content.startsWith('> ')) {
              const quoteEnd = msg.content.indexOf('\n\n');
              if (quoteEnd !== -1) {
                const header = msg.content.substring(2, quoteEnd);
                const colonIdx = header.indexOf(': ');
                if (colonIdx !== -1) {
                  quoteAuthor = header.substring(0, colonIdx);
                  quoteBody = header.substring(colonIdx + 2);
                } else {
                  quoteBody = header;
                }
                displayContent = msg.content.substring(quoteEnd + 2);
              }
            }

            return (
              <React.Fragment key={msg.id}>
                {showDate && (
                  <div className="flex justify-center py-2">
                    <span className="rounded-full bg-muted/80 backdrop-blur-xs px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-2xs">
                      {formatDateLabel(msg.created_at)}
                    </span>
                  </div>
                )}
                <div
                  className={cn(
                    'group relative flex flex-col max-w-[88%] sm:max-w-[80%]',
                    isMe ? 'ml-auto items-end' : 'items-start'
                  )}
                  onClick={() => setActiveActionMsgId(activeActionMsgId === msg.id ? null : msg.id)}
                >
                  {/* Floating Action Menu (Reactions, Reply, Copy, Edit, Delete) */}
                  {!msg.is_deleted && (
                    <div
                      className={cn(
                        'absolute -top-3.5 items-center gap-0.5 rounded-full border border-border bg-card/95 backdrop-blur-xs px-1.5 py-0.5 shadow-md z-10 transition-all',
                        isMe ? 'right-2' : 'left-2',
                        activeActionMsgId === msg.id ? 'flex' : 'hidden group-hover:flex'
                      )}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="hover:scale-125 transition-transform p-1 text-xs"
                          onClick={() => {
                            setActiveActionMsgId(null);
                            void handleToggleReaction(msg.id, emoji);
                          }}
                          title={`React ${emoji}`}
                        >
                          {emoji}
                        </button>
                      ))}
                      <span className="w-px h-3 bg-border mx-0.5" />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setReplyTo(msg);
                          setActiveActionMsgId(null);
                          inputRef.current?.focus();
                        }}
                        title="Reply"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          navigator.clipboard.writeText(displayContent);
                          toast.success('Copied to clipboard');
                          setActiveActionMsgId(null);
                        }}
                        title="Copy"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-amber-500"
                        onClick={() => {
                          setActiveActionMsgId(null);
                          void starMessage(msg.id).then(() => toast.success('Message starred'));
                        }}
                        title="Star message"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        onClick={() => {
                          setActiveActionMsgId(null);
                          void pinMessage(msg.id, { personalChatId: chatId }).then(() => {
                            void queryClient.invalidateQueries({ queryKey: ['pinned-messages', chatId] });
                            toast.success('Message pinned');
                          });
                        }}
                        title="Pin message"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </Button>
                      {isMe && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingMsg(msg);
                            setText(displayContent);
                            setActiveActionMsgId(null);
                            inputRef.current?.focus();
                          }}
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          setActiveActionMsgId(null);
                          setDeleteTargetMsg(msg);
                        }}
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}

                  <div
                    className={cn(
                      'rounded-2xl px-3.5 py-2 text-sm shadow-xs transition-shadow',
                      isMe
                        ? 'bg-emerald-600 text-white rounded-br-2xs'
                        : 'bg-card border border-border text-card-foreground rounded-bl-2xs'
                    )}
                  >
                    {/* Quoted Message Header (WhatsApp Style) */}
                    {quoteBody && (
                      <div
                        className={cn(
                          'mb-2 rounded-lg border-l-4 px-2.5 py-1 text-xs text-left cursor-pointer transition-opacity hover:opacity-90',
                          isMe ? 'bg-black/20 border-white text-white/95' : 'bg-emerald-500/10 border-emerald-600 text-foreground'
                        )}
                      >
                        {quoteAuthor && (
                          <p className="font-bold text-[11px] text-emerald-400 dark:text-emerald-300 truncate">{quoteAuthor}</p>
                        )}
                        <p className="line-clamp-2 text-xs opacity-90">{quoteBody}</p>
                      </div>
                    )}

                    {msg.is_deleted ? (
                      <p className="text-xs italic opacity-75 flex items-center gap-1.5 py-1 select-none">
                        <Ban className="h-3.5 w-3.5 shrink-0" />
                        <span>{isMe ? 'You deleted this message' : 'This message was deleted'}</span>
                      </p>
                    ) : (
                      <>
                        {displayContent && (
                          <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
                            {displayContent}
                            {msg.is_edited && <span className="text-[10px] opacity-70 ml-1.5">(edited)</span>}
                          </p>
                        )}
                        <AttachmentList attachments={attachmentsMap[msg.id]} isMe={isMe} />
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
                    onToggleReaction={(emoji) => void handleToggleReaction(msg.id, emoji)}
                  />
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
            {/* WhatsApp Quoted Reply / Edit Banner */}
            {(replyTo || editingMsg) && (
              <div className="flex items-center justify-between gap-2 border-b border-border bg-emerald-500/10 px-3 py-1.5 text-xs animate-in slide-in-from-bottom-2 duration-150">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-1 self-stretch rounded-full bg-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold text-emerald-700 dark:text-emerald-400 truncate text-[11px]">
                      {replyTo
                        ? `Replying to ${replyTo.sender?.full_name || (replyTo.sender_id === user?.id ? 'You' : title)}`
                        : 'Editing Message'}
                    </p>
                    <p className="text-muted-foreground truncate max-w-xs sm:max-w-md text-[11px]">
                      {replyTo
                        ? (replyTo.content.startsWith('> ') ? replyTo.content.split('\n\n')[1] || replyTo.content : replyTo.content)
                        : editingMsg?.content}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 text-muted-foreground hover:text-foreground shrink-0"
                  onClick={() => {
                    setReplyTo(null);
                    if (editingMsg) {
                      setEditingMsg(null);
                      setText('');
                    }
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
            <PendingAttachmentsBar
              files={pendingFiles}
              onRemove={(idx) => setPendingFiles((p) => p.filter((_, i) => i !== idx))}
            />
            <div className="flex items-end gap-1 px-2 py-1.5">
              <input
                ref={imageVideoInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  setPendingFiles((p) => [...p, ...Array.from(e.target.files || [])]);
                  e.target.value = '';
                }}
              />
              <input
                ref={documentInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  setPendingFiles((p) => [...p, ...Array.from(e.target.files || [])]);
                  e.target.value = '';
                }}
              />
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  setPendingFiles((p) => [...p, ...Array.from(e.target.files || [])]);
                  e.target.value = '';
                }}
              />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-emerald-600"
                    title="Attach media or document"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-52 p-1.5 space-y-0.5">
                  <DropdownMenuItem
                    onClick={() => imageVideoInputRef.current?.click()}
                    className="flex items-center gap-2.5 cursor-pointer py-2 px-2.5 rounded-lg text-xs"
                  >
                    <div className="h-7 w-7 rounded-full bg-violet-500/10 text-violet-600 flex items-center justify-center shrink-0">
                      <ImageIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">Photos & Videos</p>
                      <p className="text-[10px] text-muted-foreground">JPG, PNG, MP4, WebM</p>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={() => documentInputRef.current?.click()}
                    className="flex items-center gap-2.5 cursor-pointer py-2 px-2.5 rounded-lg text-xs"
                  >
                    <div className="h-7 w-7 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">Document</p>
                      <p className="text-[10px] text-muted-foreground">PDF, Word, Excel, ZIP</p>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={() => audioInputRef.current?.click()}
                    className="flex items-center gap-2.5 cursor-pointer py-2 px-2.5 rounded-lg text-xs"
                  >
                    <div className="h-7 w-7 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                      <Music className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">Audio file</p>
                      <p className="text-[10px] text-muted-foreground">MP3, WAV, AAC</p>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Textarea
                ref={inputRef}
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

      <PinnedMessagesDialog
        open={showPinnedDialog}
        onOpenChange={setShowPinnedDialog}
        context={{ personalChatId: chatId }}
        title={`Pinned in ${title}`}
      />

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

      {/* WhatsApp Style Delete Modal */}
      <WhatsAppDeleteModal
        open={!!deleteTargetMsg}
        onClose={() => setDeleteTargetMsg(null)}
        isSender={deleteTargetMsg?.sender_id === user?.id}
        onDeleteForEveryone={() => {
          if (deleteTargetMsg) void handleDeleteForEveryone(deleteTargetMsg);
        }}
        onDeleteForMe={() => {
          if (deleteTargetMsg) handleDeleteForMe(deleteTargetMsg);
        }}
      />

      {/* WhatsApp Audio & Video Call Modal */}
      <WhatsAppCallModal
        open={!!activeCall}
        onClose={() => {
          setActiveCall(null);
          setCurrentCallId(null);
          setOutgoingCallPayload(null);
        }}
        callId={currentCallId || undefined}
        isCaller={true}
        type={activeCall || 'audio'}
        contactName={title}
        contactUsername={otherUsername ? otherUsername.replace('@', '') : null}
        contactAvatarUrl={activeChat?.other_user?.avatar_url}
        outgoingSignalPayload={outgoingCallPayload}
        onCallEnded={async (durationSeconds, callType) => {
          if (!chatId || !user?.id) return;
          const formatted = durationSeconds > 0
            ? `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`
            : 'Missed';
          const body = `${callType === 'video' ? '📹 Video Call' : '📞 Audio Call'} (${formatted})`;
          try {
            await personalChatService.sendMessage(chatId, user.id, body, 'text');
            void queryClient.invalidateQueries({ queryKey: ['personal-messages', chatId] });
            void queryClient.invalidateQueries({ queryKey: ['personal-chats', user.id] });
          } catch {
            // non-blocking
          }
        }}
      />

      {/* WhatsApp Contact Info Drawer */}
      <WhatsAppContactInfoDrawer
        open={showContactDrawer}
        onClose={() => setShowContactDrawer(false)}
        contactName={title}
        contactUsername={otherUsername ? otherUsername.replace('@', '') : null}
        contactAvatarUrl={activeChat?.other_user?.avatar_url}
        contactAbout={activeChat?.other_user?.about}
        isOnline={otherIsOnline}
        lastSeenText={presenceData.last_seen_at ? `last seen ${formatLastSeen(presenceData.last_seen_at)}` : undefined}
        onStartAudioCall={() => handleStartCall('audio')}
        onStartVideoCall={() => handleStartCall('video')}
        onOpenSearch={() => setIsSearching(true)}
        onBlockToggle={() => void handleBlockToggle()}
        onReport={() => setShowReportDialog(true)}
        isBlocked={!!blockStatus?.iBlocked}
        attachments={Object.values(attachmentsMap).flat()}
      />
    </div>
  );
}
