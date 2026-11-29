import React from 'react';
import {
  Phone,
  Video,
  Search,
  Bell,
  BellOff,
  ShieldCheck,
  Ban,
  ShieldAlert,
  Image as ImageIcon,
  FileText,
  Lock,
  ChevronRight,
  X,
} from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { MessageAttachment } from '@/types';

export interface WhatsAppContactInfoDrawerProps {
  open: boolean;
  onClose: () => void;
  contactName: string;
  contactUsername?: string | null;
  contactAvatarUrl?: string | null;
  contactAbout?: string | null;
  isOnline?: boolean;
  lastSeenText?: string;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onStartAudioCall: () => void;
  onStartVideoCall: () => void;
  onOpenSearch: () => void;
  onBlockToggle: () => void;
  onReport: () => void;
  isBlocked?: boolean;
  attachments?: MessageAttachment[];
}

export function WhatsAppContactInfoDrawer({
  open,
  onClose,
  contactName,
  contactUsername,
  contactAvatarUrl,
  contactAbout,
  isOnline,
  lastSeenText,
  isMuted = false,
  onToggleMute,
  onStartAudioCall,
  onStartVideoCall,
  onOpenSearch,
  onBlockToggle,
  onReport,
  isBlocked = false,
  attachments = [],
}: WhatsAppContactInfoDrawerProps) {
  const mediaCount = attachments.filter((a) => a.file_type.startsWith('image/') || a.file_type.startsWith('video/')).length;
  const docsCount = attachments.filter((a) => !a.file_type.startsWith('image/') && !a.file_type.startsWith('video/') && !a.file_type.startsWith('audio/')).length;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-md p-0 overflow-y-auto bg-card border-l border-border">
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between sticky top-0 bg-card z-10">
          <p className="font-bold text-sm">Contact Info</p>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Profile Card */}
        <div className="p-6 flex flex-col items-center text-center border-b border-border bg-muted/10">
          <div className="relative mb-3">
            <Avatar className="h-24 w-24 border-2 border-border shadow-md">
              <AvatarImage src={contactAvatarUrl || ''} />
              <AvatarFallback className="bg-emerald-600 text-white font-bold text-2xl">
                {contactName.substring(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {isOnline && (
              <span className="absolute bottom-1 right-1 h-4 w-4 rounded-full bg-emerald-500 border-2 border-background" />
            )}
          </div>

          <h3 className="font-bold text-lg text-foreground">{contactName}</h3>
          {contactUsername && (
            <p className="text-xs font-mono font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
              @{contactUsername}
            </p>
          )}

          <p className="text-xs text-muted-foreground mt-1">
            {isOnline ? 'Online' : lastSeenText || 'Available on ITConnect'}
          </p>

          {/* Quick Action Icons (Audio, Video, Search) */}
          <div className="flex items-center gap-6 mt-5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartAudioCall();
              }}
              className="flex flex-col items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:opacity-80 transition-opacity"
            >
              <div className="h-10 w-10 rounded-full bg-emerald-500/15 flex items-center justify-center">
                <Phone className="h-4 w-4" />
              </div>
              <span className="font-medium">Audio</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartVideoCall();
              }}
              className="flex flex-col items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:opacity-80 transition-opacity"
            >
              <div className="h-10 w-10 rounded-full bg-emerald-500/15 flex items-center justify-center">
                <Video className="h-4 w-4" />
              </div>
              <span className="font-medium">Video</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSearch();
              }}
              className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                <Search className="h-4 w-4" />
              </div>
              <span className="font-medium">Search</span>
            </button>
          </div>
        </div>

        {/* About / Bio */}
        <div className="p-4 border-b border-border space-y-1">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">About</p>
          <p className="text-xs text-foreground font-medium">
            {contactAbout || 'Hey there! I am using ITConnect.'}
          </p>
        </div>

        {/* Media & Docs Summary */}
        <div className="p-4 border-b border-border space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground">Media, links and docs</p>
            <Badge variant="secondary" className="text-[10px]">
              {attachments.length} items
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            <div className="flex items-center gap-2 p-2 rounded-lg bg-muted/40 border border-border">
              <ImageIcon className="h-4 w-4 text-emerald-600 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium truncate">Photos & Videos</p>
                <p className="text-[10px] text-muted-foreground">{mediaCount} files</p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2 rounded-lg bg-muted/40 border border-border">
              <FileText className="h-4 w-4 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium truncate">Documents</p>
                <p className="text-[10px] text-muted-foreground">{docsCount} files</p>
              </div>
            </div>
          </div>
        </div>

        {/* Settings & Privacy */}
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {isMuted ? <BellOff className="h-4 w-4 text-muted-foreground" /> : <Bell className="h-4 w-4 text-muted-foreground" />}
              <div>
                <p className="text-xs font-semibold">Mute notifications</p>
                <p className="text-[10px] text-muted-foreground">Silence message notifications</p>
              </div>
            </div>
            {onToggleMute && <Switch checked={isMuted} onCheckedChange={onToggleMute} />}
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <Lock className="h-4 w-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Encryption</p>
              <p className="text-[10px] text-muted-foreground truncate">
                Messages and calls are end-to-end encrypted
              </p>
            </div>
          </div>
        </div>

        {/* Actions (Block / Report) */}
        <div className="p-4 space-y-2">
          <Button
            variant="ghost"
            className="w-full justify-start text-xs font-semibold text-destructive hover:bg-destructive/10 gap-2.5"
            onClick={onBlockToggle}
          >
            <Ban className="h-4 w-4" />
            {isBlocked ? `Unblock ${contactName}` : `Block ${contactName}`}
          </Button>

          <Button
            variant="ghost"
            className="w-full justify-start text-xs font-semibold text-destructive hover:bg-destructive/10 gap-2.5"
            onClick={onReport}
          >
            <ShieldAlert className="h-4 w-4" />
            Report {contactName}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
