import type { MessageReaction } from '@/types';
import { cn } from '@/lib/utils';

interface ReactionBarProps {
  reactions?: MessageReaction[];
  currentUserId: string;
  onToggleReaction: (emoji: string, hasReacted: boolean) => void;
}

export function ReactionBar({
  reactions,
  currentUserId,
  onToggleReaction,
}: ReactionBarProps) {
  if (!reactions || reactions.length === 0) return null;

  const grouped = new Map<string, { count: number; mine: boolean }>();
  for (const r of reactions) {
    const entry = grouped.get(r.emoji) ?? { count: 0, mine: false };
    entry.count += 1;
    if (r.user_id === currentUserId) entry.mine = true;
    grouped.set(r.emoji, entry);
  }

  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {Array.from(grouped.entries()).map(([emoji, info]) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onToggleReaction(emoji, info.mine)}
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors',
            info.mine
              ? 'border-primary/50 bg-primary/10 text-primary font-medium'
              : 'border-border bg-muted/40 hover:bg-muted text-foreground'
          )}
        >
          <span>{emoji}</span>
          <span className="text-[11px]">{info.count}</span>
        </button>
      ))}
    </div>
  );
}
