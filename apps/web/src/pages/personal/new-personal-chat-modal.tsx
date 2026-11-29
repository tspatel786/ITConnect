import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Search, MessageCirclePlus, Loader2, Phone, AtSign, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { personalChatService } from '@/services/personal-chat.service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';

interface NewPersonalChatModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted?: (chatId: string) => void;
}

export function NewPersonalChatModal({
  open,
  onOpenChange,
  onStarted,
}: NewPersonalChatModalProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [results, setResults] = useState<
    Array<{
      id: string;
      full_name: string;
      avatar_url: string | null;
      phone: string | null;
      username?: string | null;
      about?: string | null;
    }>
  >([]);

  const handleSearch = async (val: string) => {
    setQuery(val);
    if (!user) return;
    setSearching(true);
    try {
      const found = await personalChatService.findUserByPhoneOrUsername(val, user.id);
      setResults(found);
    } catch {
      // ignore transient search errors
    } finally {
      setSearching(false);
    }
  };

  // Pre-load available users as soon as modal opens
  useEffect(() => {
    if (open && user?.id) {
      void handleSearch('');
    }
  }, [open, user?.id]);

  const handleStart = async (otherUserId: string) => {
    setStartingId(otherUserId);
    try {
      const chatId = await personalChatService.startPersonalChat(otherUserId);
      await queryClient.invalidateQueries({ queryKey: ['personal-chats'] });
      await queryClient.invalidateQueries({ queryKey: ['personal-chat-details', chatId] });
      onOpenChange(false);
      setQuery('');
      setResults([]);
      if (onStarted) {
        onStarted(chatId);
      } else {
        navigate(`/personal/${chatId}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start chat');
    } finally {
      setStartingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold">
            <MessageCirclePlus className="h-5 w-5 text-emerald-600" />
            New WhatsApp-Style Chat
          </DialogTitle>
          <DialogDescription className="text-xs">
            Find anyone instantly by their @username or full name.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => void handleSearch(e.target.value)}
            placeholder="Type @username or name..."
            className="pl-9 text-sm"
            autoFocus
          />
        </div>

        <div className="h-60 sm:h-72 max-h-[50dvh] overflow-y-auto overscroll-contain rounded-xl border border-border p-1 bg-muted/10">
          {searching ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-1">
              <p className="text-xs text-muted-foreground">
                {query.trim().length === 0
                  ? 'No users found on this platform yet.'
                  : `No users found matching "${query}".`}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-3 rounded-lg p-2.5 hover:bg-emerald-500/10 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="h-10 w-10 border border-border">
                      <AvatarImage src={person.avatar_url || ''} />
                      <AvatarFallback className="text-xs font-semibold bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
                        {person.full_name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold truncate">{person.full_name}</p>
                        {person.username && (
                          <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                            @{person.username}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {person.about || 'Available on ITConnect'}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 shrink-0"
                    disabled={startingId === person.id}
                    onClick={() => void handleStart(person.id)}
                  >
                    {startingId === person.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <>
                        <MessageCircle className="h-3.5 w-3.5" />
                        Chat
                      </>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
