import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { MessageSquare, Send } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { insertMentions } from '@/services/message-receipts.service';
import type { Message } from '@/types';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';

export interface ThreadParentMessage {
  id: string;
  content: string;
  created_at: string;
  channel_id?: string | null;
  group_id?: string | null;
  conversation_id?: string | null;
  personal_chat_id?: string | null;
  sender?: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

interface ThreadReply extends Message {
  sender: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
  } | null;
}

function getInitials(name?: string | null) {
  if (!name) return 'U';
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2);
}

interface ThreadDrawerProps {
  parentMessage: ThreadParentMessage | null;
  onClose: () => void;
}

export function ThreadDrawer({ parentMessage, onClose }: ThreadDrawerProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [replyText, setReplyText] = useState('');

  const parentId = parentMessage?.id ?? null;

  const { data: replies = [], isLoading } = useQuery({
    queryKey: ['thread-replies', parentId],
    enabled: !!parentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('messages')
        .select(
          `
          *,
          sender:profiles!messages_sender_id_fkey(id, full_name, avatar_url)
        `
        )
        .eq('parent_id', parentId!)
        .eq('is_deleted', false)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return (data as unknown as ThreadReply[]) || [];
    },
  });

  useEffect(() => {
    if (!parentId) return;
    const ch = supabase
      .channel(`thread-${parentId}-${crypto.randomUUID().slice(0, 8)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `parent_id=eq.${parentId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['thread-replies', parentId] });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [parentId, queryClient]);

  const sendReplyMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!parentMessage || !user) throw new Error('Missing context');
      const { data: inserted, error } = await supabase
        .from('messages')
        .insert({
          channel_id: parentMessage.channel_id ?? null,
          group_id: parentMessage.group_id ?? null,
          conversation_id: parentMessage.conversation_id ?? null,
          personal_chat_id: parentMessage.personal_chat_id ?? null,
          parent_id: parentMessage.id,
          sender_id: user.id,
          content,
          type: 'text',
        } as unknown as never)
        .select('id')
        .single();
      if (error) throw error;
      if (inserted && typeof inserted === 'object' && 'id' in inserted) {
        insertMentions((inserted as { id: string }).id, content, {
          channelId: parentMessage.channel_id ?? undefined,
          conversationId: parentMessage.conversation_id ?? undefined,
          personalChatId: parentMessage.personal_chat_id ?? undefined,
        }).catch(console.error);
      }
    },
    onSuccess: () => {
      setReplyText('');
      void queryClient.invalidateQueries({ queryKey: ['thread-replies', parentId] });
      void queryClient.invalidateQueries({ queryKey: ['thread-reply-counts'] });
    },
    onError: () => toast.error('Failed to send reply'),
  });

  const handleSend = () => {
    const trimmed = replyText.trim();
    if (!trimmed || sendReplyMutation.isPending) return;
    sendReplyMutation.mutate(trimmed);
  };

  return (
    <Sheet open={!!parentMessage} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full sm:w-96 p-0 flex flex-col">
        <SheetHeader className="px-4 py-3 border-b border-border shrink-0">
          <SheetTitle className="flex items-center gap-2 text-sm font-semibold">
            <MessageSquare className="h-4 w-4" />
            Thread
          </SheetTitle>
        </SheetHeader>

        {parentMessage && (
          <>
            <ScrollArea className="flex-1">
              <div className="p-4 space-y-4">
                {/* Parent message */}
                <div className="flex items-start gap-3">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarImage src={parentMessage.sender?.avatar_url || ''} />
                    <AvatarFallback className="text-xs">
                      {getInitials(parentMessage.sender?.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold">
                        {parentMessage.sender?.full_name || 'Unknown'}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(parentMessage.created_at), 'h:mm a')}
                      </span>
                    </div>
                    <p className="text-sm mt-0.5 whitespace-pre-wrap break-words">
                      {parentMessage.content}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Separator className="flex-1" />
                  <span className="text-xs text-muted-foreground shrink-0">
                    {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
                  </span>
                  <Separator className="flex-1" />
                </div>

                {isLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {replies.map((reply) => (
                      <div key={reply.id} className="flex items-start gap-2.5">
                        <Avatar className="h-7 w-7 shrink-0">
                          <AvatarImage src={reply.sender?.avatar_url || ''} />
                          <AvatarFallback className="text-[10px]">
                            {getInitials(reply.sender?.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs font-semibold">
                              {reply.sender?.full_name || 'Unknown'}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {format(new Date(reply.created_at), 'h:mm a')}
                            </span>
                          </div>
                          <p className="text-sm mt-0.5 whitespace-pre-wrap break-words">
                            {reply.content}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* Reply composer */}
            <div className="p-3 border-t border-border bg-card shrink-0">
              <div className="flex items-end gap-2 rounded-lg border border-input bg-background px-3 py-2">
                <Textarea
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Reply in thread..."
                  className="flex-1 min-h-[36px] max-h-32 border-0 shadow-none resize-none text-sm focus-visible:ring-0 p-0 bg-transparent"
                  rows={1}
                />
                <Button
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  disabled={!replyText.trim() || sendReplyMutation.isPending}
                  onClick={handleSend}
                >
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
