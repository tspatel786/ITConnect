import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MessageCirclePlus, Loader2, Phone, AtSign } from 'lucide-react';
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
    if (!user || val.trim().length < 2) {
      setResults([]);
      return;
    }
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

  const handleStart = async (otherUserId: string) => {
    setStartingId(otherUserId);
    try {
      const chatId = await personalChatService.startPersonalChat(otherUserId);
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
          <DialogTitle className="flex items-center gap-2">
            <MessageCirclePlus className="h-4 w-4 text-primary" />
            New Personal Chat
          </DialogTitle>
          <DialogDescription>
            Find someone by mobile number, @username, or full name.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => void handleSearch(e.target.value)}
            placeholder="Search +919876543210, @username, or name..."
            className="pl-9"
            autoFocus
          />
        </div>

        <ScrollArea className="h-64 rounded-md border border-border p-1">
          {searching ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-12 px-4">
              {query.trim().length < 2
                ? 'Type at least 2 characters to search people.'
                : 'No matching users found.'}
            </p>
          ) : (
            <div className="space-y-1">
              {results.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-3 rounded-md p-2 hover:bg-muted/50"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src={person.avatar_url || ''} />
                      <AvatarFallback className="text-xs">
                        {person.full_name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{person.full_name}</p>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        {person.phone && (
                          <span className="inline-flex items-center gap-0.5">
                            <Phone className="h-3 w-3" />
                            {person.phone}
                          </span>
                        )}
                        {person.username && (
                          <span className="inline-flex items-center gap-0.5">
                            <AtSign className="h-3 w-3" />
                            {person.username}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={startingId === person.id}
                    onClick={() => void handleStart(person.id)}
                  >
                    {startingId === person.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      'Chat'
                    )}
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
