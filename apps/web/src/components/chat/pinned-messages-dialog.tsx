import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Pin, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getPinnedMessages, unpinMessage } from '@/services/message-receipts.service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

interface PinnedMessagesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: {
    channelId?: string;
    conversationId?: string;
    personalChatId?: string;
  };
  title?: string;
}

interface PinnedRow {
  id: string;
  message_id: string;
  created_at: string;
  messages?: {
    id: string;
    content: string;
    created_at: string;
    profiles?: { full_name?: string | null } | null;
  } | null;
}

export function PinnedMessagesDialog({
  open,
  onOpenChange,
  context,
  title = 'Pinned Messages',
}: PinnedMessagesDialogProps) {
  const queryClient = useQueryClient();
  const key = context.channelId || context.conversationId || context.personalChatId || 'none';

  const { data: pinned = [], isLoading } = useQuery({
    queryKey: ['pinned-messages', key],
    enabled: open && key !== 'none',
    queryFn: () => getPinnedMessages(context),
  });

  const handleUnpin = async (messageId: string) => {
    try {
      await unpinMessage(messageId);
      toast.success('Message unpinned');
      void queryClient.invalidateQueries({ queryKey: ['pinned-messages', key] });
    } catch {
      toast.error('Failed to unpin message');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Pin className="h-4 w-4 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>
            Important messages pinned in this conversation for quick reference.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-96 pr-2">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : pinned.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Pin className="h-8 w-8 text-muted-foreground/40 mx-auto" />
              <p className="text-sm font-medium">No pinned messages yet</p>
              <p className="text-xs text-muted-foreground">
                Hover over any message and click the pin icon to highlight it here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 py-1">
              {(pinned as unknown as PinnedRow[]).map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border bg-muted/30 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {item.messages?.profiles?.full_name || 'Member'}
                      </span>
                      {item.messages?.created_at && (
                        <span className="text-muted-foreground">
                          {format(new Date(item.messages.created_at), 'MMM d, h:mm a')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                      {item.messages?.content || 'Message unavailable'}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={() => void handleUnpin(item.message_id)}
                    title="Unpin message"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
