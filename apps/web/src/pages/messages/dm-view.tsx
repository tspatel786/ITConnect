import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Phone,
  Video,
  Mic,
  Paperclip,
  Send,
  Pencil,
  Trash2,
  Users,
  Check,
  X,
  Reply,
  MessageSquare,
  Search,
  Pin,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { callSignalingService } from '@/services/call-signaling.service';
import { EmojiPicker } from '@/components/chat/emoji-picker';
import { AttachmentList, PendingAttachmentsBar } from '@/components/chat/attachment-list';
import { ReactionBar } from '@/components/chat/reaction-bar';
import { ThreadDrawer, type ThreadParentMessage } from '@/components/chat/thread-drawer';
import { MeetingRoomModal } from '@/pages/meetings/meeting-room-modal';
import { WhatsAppCallModal } from '@/components/chat/whatsapp-call-modal';
import { WhatsAppDeleteModal } from '@/components/chat/whatsapp-delete-modal';
import { WhatsAppAudioPlayer } from '@/components/chat/whatsapp-audio-player';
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
  onPin: (messageId: string) => void;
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
  onPin,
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

        {/* Audio / Voice Note Player */}
        {attachments && attachments.some((a) => a.file_type?.startsWith('audio/') || a.file_name?.endsWith('.webm') || a.file_name?.endsWith('.mp3')) && (
          <div className="my-1.5 max-w-sm">
            {attachments
              .filter((a) => a.file_type?.startsWith('audio/') || a.file_name?.endsWith('.webm') || a.file_name?.endsWith('.mp3'))
              .map((a) => (
                <WhatsAppAudioPlayer key={a.id} src={a.file_url} fileName={a.file_name} isMe={isMe} />
              ))}
          </div>
        )}

        <AttachmentList attachments={attachments?.filter((a) => !a.file_type?.startsWith('audio/') && !a.file_name?.endsWith('.webm') && !a.file_name?.endsWith('.mp3'))} />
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
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => onPin(msg.id)}
            title="Pin message"
          >
            <Pin className="h-3 w-3" />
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
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [threadParent, setThreadParent] = useState<ThreadParentMessage | null>(null);
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [joinInfo, setJoinInfo] = useState<MeetingRoomJoinInfo | null>(null);

  // WebRTC Audio/Video Calls
  const [activeCallType, setActiveCallType] = useState<'audio' | 'video' | null>(null);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);

  // WhatsApp Delete Modal
  const [deleteTargetMsg, setDeleteTargetMsg] = useState<MessageWithSender | null>(null);
  const [deletedForMeIds, setDeletedForMeIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem(`itconnect_dm_deleted_for_me_${user?.id || 'guest'}`);
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Voice Note Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

  const sortedMessages = useMemo(() => {
    if (!searchTerm.trim()) return messages;
    const q = searchTerm.toLowerCase();
    return messages.filter((m) => m.content.toLowerCase().includes(q));
  }, [messages, searchTerm]);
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

  const handleSend = async (
    overrideContent?: string,
    overrideType?: 'text' | 'image' | 'file' | 'system' | 'audio' | 'video',
    overrideFiles?: File[]
  ) => {
    const content = (overrideContent !== undefined ? overrideContent : composerText).trim();
    const filesToSend = overrideFiles !== undefined ? overrideFiles : [...pendingFiles];
    if ((!content && filesToSend.length === 0) || !user?.id || !conversationId) return;
    setSending(true);
    try {
      if (overrideContent === undefined) setComposerText('');
      if (overrideFiles === undefined) setPendingFiles([]);
      const text = content || 'Shared an attachment';
      const type = overrideType || (
        filesToSend.length > 0
          ? filesToSend[0].type.startsWith('image/')
            ? 'image'
            : filesToSend[0].type.startsWith('audio/')
            ? 'audio'
            : 'file'
          : 'text'
      );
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
      if (overrideContent === undefined) setComposerText(content);
      if (overrideFiles === undefined) setPendingFiles(filesToSend);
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

  const handleDeleteForEveryone = async (msg: MessageWithSender) => {
    try {
      await dmService.deleteMessage(msg.id);
      toast.success('Message deleted for everyone');
      void queryClient.invalidateQueries({ queryKey: ['dm-messages', conversationId] });
    } catch {
      toast.error('Failed to delete message');
    }
  };

  const handleDeleteForMe = (msg: MessageWithSender) => {
    const updated = new Set(deletedForMeIds);
    updated.add(msg.id);
    setDeletedForMeIds(updated);
    try {
      localStorage.setItem(
        `itconnect_dm_deleted_for_me_${user?.id || 'guest'}`,
        JSON.stringify(Array.from(updated))
      );
    } catch {}
    toast.success('Message deleted for you');
  };

  // Direct Peer-to-Peer Audio & Video Call with Ringing
  const [outgoingCallPayload, setOutgoingCallPayload] = useState<import('@/services/call-signaling.service').CallSignalPayload | null>(null);

  const handleStartDirectCall = (type: 'audio' | 'video') => {
    if (!user?.id || !otherMembers[0]?.user_id) {
      toast.error('Recipient is not available for call');
      return;
    }
    const newCallId = crypto.randomUUID();
    const signalPayload = {
      callId: newCallId,
      callerId: user.id,
      callerName: profile?.full_name || user.email?.split('@')[0] || 'User',
      callerAvatar: profile?.avatar_url,
      targetUserId: otherMembers[0].user_id,
      callType: type,
      chatId: conversationId,
      timestamp: Date.now(),
    };
    setActiveCallId(newCallId);
    setActiveCallType(type);
    setOutgoingCallPayload(signalPayload);

    void callSignalingService.sendIncomingCall(signalPayload);
  };

  // Group Huddle Call
  const handleStartGroupCall = async () => {
    const wsId = workspaceId || conversation?.workspace_id;
    if (!wsId || !user) return;
    try {
      const mtg = await meetingService.createMeeting({
        workspaceId: wsId,
        hostId: user.id,
        title: `Huddle: ${headerName}`,
        type: 'video',
        instant: true,
      });
      const info = await meetingService.joinMeetingRoom(mtg.id, user.id);
      setJoinInfo(info);
      setActiveMeeting(mtg);

      // Post group notification message
      await dmService.sendDM(
        conversationId!,
        user.id,
        `📹 Group Huddle started by ${profile?.full_name || 'Host'}. Join the call room now!`,
        'text'
      );
      void queryClient.invalidateQueries({ queryKey: ['dm-messages', conversationId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start call');
    }
  };

  // Voice Note Recording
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
          {!isGroup ? (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                title="Audio Call"
                onClick={() => handleStartDirectCall('audio')}
              >
                <Phone className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                title="Video Call"
                onClick={() => handleStartDirectCall('video')}
              >
                <Video className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs text-emerald-600"
              onClick={() => void handleStartGroupCall()}
            >
              <Video className="h-4 w-4" />
              <span className="hidden sm:inline">Start Huddle</span>
            </Button>
          )}
          <Button
            variant={searchOpen ? 'secondary' : 'ghost'}
            size="icon"
            className="h-8 w-8"
            title="Search messages"
            onClick={() => {
              setSearchOpen((s) => !s);
              if (searchOpen) setSearchTerm('');
            }}
          >
            <Search className="h-4 w-4 text-muted-foreground" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="Pinned messages"
            onClick={() => setPinnedOpen(true)}
          >
            <Pin className="h-4 w-4 text-muted-foreground" />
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

      {searchOpen && (
        <div className="px-4 py-2 border-b border-border bg-muted/30 flex items-center gap-2 shrink-0">
          <Search className="h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search messages in this conversation..."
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
              {sortedMessages.filter((m) => !deletedForMeIds.has(m.id)).map((msg, idx, arr) => {
                const prev = idx > 0 ? arr[idx - 1] : null;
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
                        onPin={(id) => {
                          void pinMessage(id, { conversationId }).then(() => {
                            void queryClient.invalidateQueries({ queryKey: ['pinned-messages', conversationId] });
                            toast.success('Message pinned');
                          });
                        }}
                        onEdit={handleEdit}
                        onDelete={() => setDeleteTargetMsg(msg)}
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

        {isRecording ? (
          <div className="flex items-center justify-between gap-3 px-3 py-2 bg-rose-500/10 rounded-xl border border-rose-500/30">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-rose-600 animate-ping shrink-0" />
              <span className="text-xs font-mono font-medium text-rose-600">
                Recording {Math.floor(recordingSeconds / 60)}:{(recordingSeconds % 60).toString().padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-destructive h-8"
                onClick={cancelRecording}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 h-8 px-3"
                onClick={stopAndSendRecording}
              >
                <Send className="h-3.5 w-3.5" />
                Send Voice Note
              </Button>
            </div>
          </div>
        ) : (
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
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-emerald-600"
                onClick={() => void startRecording()}
                title="Record voice note"
              >
                <Mic className="h-4 w-4" />
              </Button>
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
        )}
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

      <PinnedMessagesDialog
        open={pinnedOpen}
        onOpenChange={setPinnedOpen}
        context={{ conversationId }}
        title={`Pinned in ${headerName}`}
      />

      <ThreadDrawer parentMessage={threadParent} onClose={() => setThreadParent(null)} />

      <MeetingRoomModal
        meeting={activeMeeting}
        joinInfo={joinInfo}
        onClose={() => {
          setActiveMeeting(null);
          setJoinInfo(null);
        }}
      />

      {/* 1-on-1 WebRTC WhatsApp Call Modal */}
      <WhatsAppCallModal
        open={!!activeCallType}
        onClose={() => {
          setActiveCallType(null);
          setActiveCallId(null);
          setOutgoingCallPayload(null);
        }}
        callId={activeCallId || undefined}
        isCaller={true}
        type={activeCallType || 'audio'}
        contactName={headerName}
        contactAvatarUrl={otherMembers[0]?.profile?.avatar_url}
        outgoingSignalPayload={outgoingCallPayload}
        onCallEnded={async (durationSeconds, callType) => {
          if (!conversationId || !user?.id) return;
          const formatted = durationSeconds > 0
            ? `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`
            : 'Missed';
          const body = `${callType === 'video' ? '📹 Video Call' : '📞 Audio Call'} (${formatted})`;
          try {
            await dmService.sendDM(conversationId, user.id, body, 'text');
            void queryClient.invalidateQueries({ queryKey: ['dm-messages', conversationId] });
          } catch {
            // non-blocking
          }
        }}
      />

      {/* WhatsApp Delete Modal */}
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
    </div>
  );
}
