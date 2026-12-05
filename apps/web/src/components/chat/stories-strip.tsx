import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Plus, Trash2, Image as ImageIcon, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { personalChatService, type UserStoryItem } from '@/services/personal-chat.service';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function StoriesStrip() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);
  const [viewingUserStories, setViewingUserStories] = useState<UserStoryItem[] | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: stories = [] } = useQuery({
    queryKey: ['user-stories'],
    enabled: !!user?.id,
    queryFn: () => personalChatService.getActiveStories(),
    refetchInterval: 30_000,
  });

  // Realtime sync whenever a status is posted or deleted
  useEffect(() => {
    if (!user?.id) return;
    const ch = supabase
      .channel(`stories-realtime-${user.id}-${crypto.randomUUID().slice(0, 6)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_stories' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['user-stories'] });
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [user?.id, queryClient]);

  // Group stories by user
  const groupedByUser = useMemo(() => {
    const map = new Map<string, UserStoryItem[]>();
    for (const s of stories) {
      const existing = map.get(s.user_id) || [];
      existing.push(s);
      map.set(s.user_id, existing);
    }
    return Array.from(map.entries());
  }, [stories]);

  const myStories = useMemo(
    () => stories.filter((s) => s.user_id === user?.id),
    [stories, user?.id]
  );

  const handleCreateStory = async () => {
    if (!user?.id) return;
    if (!caption.trim() && !mediaFile) {
      toast.error('Please enter a status message or select an image');
      return;
    }
    setCreating(true);
    try {
      await personalChatService.createStory(user.id, caption, mediaFile || undefined);
      toast.success('24h status update posted!');
      setCaption('');
      setMediaFile(null);
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['user-stories'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post status');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await personalChatService.deleteStory(storyId);
      toast.success('Status deleted');
      setViewingUserStories(null);
      void queryClient.invalidateQueries({ queryKey: ['user-stories'] });
    } catch {
      toast.error('Failed to delete status');
    }
  };

  const currentViewed = viewingUserStories?.[activeIndex] || null;

  return (
    <>
      <div className="px-3 py-2 border-b border-border bg-card/50 shrink-0">
        <div className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar">
          {/* My Status button */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (myStories.length > 0) {
                    setViewingUserStories(myStories);
                    setActiveIndex(0);
                  } else {
                    setCreateOpen(true);
                  }
                }}
                className={`rounded-full p-0.5 ${
                  myStories.length > 0
                    ? 'ring-2 ring-emerald-500'
                    : 'ring-1 ring-border'
                }`}
                title={myStories.length > 0 ? 'View my status' : 'Add status'}
              >
                <Avatar className="h-10 w-10">
                  <AvatarImage src={profile?.avatar_url || ''} />
                  <AvatarFallback className="text-xs font-semibold bg-emerald-600/15 text-emerald-700">
                    {(profile?.full_name || 'Me').substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-emerald-600 text-white flex items-center justify-center border border-card shadow-xs hover:bg-emerald-700"
                title="Add new 24h status"
              >
                <Plus className="h-2.5 w-2.5" />
              </button>
            </div>
            <span className="text-[10px] text-muted-foreground max-w-[52px] truncate">My Status</span>
          </div>

          {/* Contacts' active 24h stories */}
          {groupedByUser
            .filter(([uid]) => uid !== user?.id)
            .map(([uid, items]) => {
              const first = items[0];
              const name = first.profile?.full_name || 'Contact';
              return (
                <button
                  key={uid}
                  type="button"
                  onClick={() => {
                    setViewingUserStories(items);
                    setActiveIndex(0);
                  }}
                  className="flex flex-col items-center gap-1 shrink-0"
                >
                  <div className="rounded-full p-0.5 ring-2 ring-emerald-500">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={first.profile?.avatar_url || ''} />
                      <AvatarFallback className="text-xs font-semibold">
                        {name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </div>
                  <span className="text-[10px] text-foreground max-w-[52px] truncate">
                    {name.split(' ')[0]}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Create Story Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Post 24-Hour Status</DialogTitle>
            <DialogDescription>
              Share a quick photo or text update. It disappears automatically after 24 hours.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="What's on your mind?"
              maxLength={200}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
            />
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs"
                onClick={() => fileRef.current?.click()}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {mediaFile ? mediaFile.name : 'Add Photo / Video (Optional)'}
              </Button>
              {mediaFile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs text-destructive"
                  onClick={() => setMediaFile(null)}
                >
                  Remove
                </Button>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              onClick={() => void handleCreateStory()}
              disabled={creating}
            >
              {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Post Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Story Dialog */}
      <Dialog open={!!currentViewed} onOpenChange={(o) => !o && setViewingUserStories(null)}>
        <DialogContent className="sm:max-w-md bg-slate-950 text-white border-slate-800">
          {currentViewed && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between pr-6">
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={currentViewed.profile?.avatar_url || ''} />
                      <AvatarFallback className="text-xs bg-emerald-600 text-white">
                        {(currentViewed.profile?.full_name || 'U').substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <DialogTitle className="text-sm text-white">
                        {currentViewed.profile?.full_name || 'Status Update'}
                      </DialogTitle>
                      <DialogDescription className="text-[11px] text-slate-400">
                        {formatDistanceToNow(new Date(currentViewed.created_at), { addSuffix: true })}
                      </DialogDescription>
                    </div>
                  </div>
                  {currentViewed.user_id === user?.id && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-emerald-400 hover:bg-emerald-500/20"
                        onClick={() => {
                          setViewingUserStories(null);
                          setCreateOpen(true);
                        }}
                        title="Add another status"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-400 hover:bg-rose-500/20"
                        onClick={() => void handleDeleteStory(currentViewed.id)}
                        title="Delete status"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </DialogHeader>

              <div className="py-4 flex flex-col items-center justify-center min-h-[220px] rounded-xl bg-slate-900/90 border border-white/10 p-4 text-center space-y-3">
                {currentViewed.media_url &&
                  (/\.(mp4|webm|mov|ogg)(\?|$)/i.test(currentViewed.media_url) ? (
                    <video
                      src={currentViewed.media_url}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-72 rounded-lg object-contain bg-black"
                    />
                  ) : (
                    <img
                      src={currentViewed.media_url}
                      alt={currentViewed.caption || 'Story'}
                      className="max-h-72 rounded-lg object-contain"
                    />
                  ))}
                {currentViewed.caption && (
                  <p className="text-sm text-white/95 whitespace-pre-wrap">{currentViewed.caption}</p>
                )}
              </div>

              {viewingUserStories && viewingUserStories.length > 1 && (
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={activeIndex === 0}
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  >
                    Previous
                  </Button>
                  <span>
                    {activeIndex + 1} / {viewingUserStories.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={activeIndex >= viewingUserStories.length - 1}
                    onClick={() => setActiveIndex((i) => Math.min(viewingUserStories.length - 1, i + 1))}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
