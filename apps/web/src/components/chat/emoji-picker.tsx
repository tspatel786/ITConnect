import { useState, useMemo } from 'react';
import { Smile, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const EMOJI_CATEGORIES: { label: string; emojis: { char: string; name: string }[] }[] = [
  {
    label: 'Smileys',
    emojis: [
      { char: '😀', name: 'grin' },
      { char: '😂', name: 'joy laugh' },
      { char: '😊', name: 'smile blush' },
      { char: '😍', name: 'heart eyes love' },
      { char: '🤔', name: 'think' },
      { char: '😎', name: 'cool sunglasses' },
      { char: '🥳', name: 'party celebrate' },
      { char: '😮', name: 'wow surprised' },
      { char: '😢', name: 'sad cry' },
      { char: '😅', name: 'sweat nervous' },
      { char: '🙏', name: 'pray thanks' },
      { char: '🤗', name: 'hug' },
    ],
  },
  {
    label: 'Reactions & Gestures',
    emojis: [
      { char: '👍', name: 'thumbs up yes' },
      { char: '👎', name: 'thumbs down no' },
      { char: '👏', name: 'clap' },
      { char: '🙌', name: 'raise hands' },
      { char: '🤝', name: 'handshake agree' },
      { char: '💪', name: 'strong flex' },
      { char: '✌️', name: 'peace' },
      { char: '👋', name: 'wave hello' },
    ],
  },
  {
    label: 'Hearts & Symbols',
    emojis: [
      { char: '❤️', name: 'heart red love' },
      { char: '🔥', name: 'fire hot' },
      { char: '🎉', name: 'tada party' },
      { char: '✨', name: 'sparkles' },
      { char: '🚀', name: 'rocket launch' },
      { char: '✅', name: 'check done' },
      { char: '⚠️', name: 'warning alert' },
      { char: '💯', name: '100 perfect' },
      { char: '👀', name: 'eyes look' },
      { char: '💡', name: 'idea bulb' },
      { char: '📌', name: 'pin' },
      { char: '🏆', name: 'trophy win' },
    ],
  },
];

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  triggerClassName?: string;
  align?: 'start' | 'end' | 'center';
}

export function EmojiPicker({
  onSelect,
  triggerClassName = 'h-8 w-8 text-muted-foreground hover:text-foreground',
  align = 'start',
}: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return EMOJI_CATEGORIES;
    return EMOJI_CATEGORIES.map((cat) => ({
      ...cat,
      emojis: cat.emojis.filter((e) => e.name.includes(q) || e.char === q),
    })).filter((cat) => cat.emojis.length > 0);
  }, [query]);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={triggerClassName}
          title="Insert emoji"
          aria-label="Insert emoji"
        >
          <Smile className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-72 p-2.5">
        <div className="relative mb-2">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emoji..."
            className="h-7 pl-7 text-xs"
          />
        </div>
        <div className="max-h-56 overflow-y-auto space-y-2.5">
          {filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No emojis found</p>
          ) : (
            filtered.map((cat) => (
              <div key={cat.label}>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 px-1">
                  {cat.label}
                </p>
                <div className="grid grid-cols-6 gap-1">
                  {cat.emojis.map((item) => (
                    <button
                      key={item.char}
                      type="button"
                      className="h-8 w-8 flex items-center justify-center rounded hover:bg-accent text-base transition-colors"
                      onClick={() => {
                        onSelect(item.char);
                        setOpen(false);
                        setQuery('');
                      }}
                      title={item.name}
                    >
                      {item.char}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
