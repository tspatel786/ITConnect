import { useEffect, useState } from 'react';
import { Download, FileText, Image as ImageIcon, Loader2, Play, Video as VideoIcon, X } from 'lucide-react';
import { toast } from 'sonner';
import type { MessageAttachment } from '@/types';
import { attachmentService } from '@/services/attachment.service';
import { Button } from '@/components/ui/button';
import { MediaLightbox } from '@/components/chat/media-lightbox';
import { WhatsAppAudioPlayer } from '@/components/chat/whatsapp-audio-player';

function AttachmentItem({ attachment, isMe = false }: { attachment: MessageAttachment; isMe?: boolean }) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const isImage = attachment.file_type.startsWith('image/');
  const isVideo = attachment.file_type.startsWith('video/');
  const isAudio = attachment.file_type.startsWith('audio/');

  useEffect(() => {
    let active = true;
    if (attachment.file_url.startsWith('http://') || attachment.file_url.startsWith('https://')) {
      setSignedUrl(attachment.file_url);
      return;
    }

    attachmentService
      .getSignedUrl(attachment.file_url)
      .then((url) => {
        if (active) setSignedUrl(url);
      })
      .catch((err) => {
        console.warn('Failed to get signed URL:', err);
      });

    return () => {
      active = false;
    };
  }, [attachment.file_url]);

  const handleDownload = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDownloading(true);
    try {
      await attachmentService.downloadAttachment(attachment);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to download file');
    } finally {
      setDownloading(false);
    }
  };

  // 1. Audio / Voice Note
  if (isAudio) {
    return (
      <div className="my-1">
        <WhatsAppAudioPlayer src={attachment.file_url} fileName={attachment.file_name} isMe={isMe} />
      </div>
    );
  }

  // 2. Video Player
  if (isVideo) {
    return (
      <>
        <div className="group/att relative inline-block max-w-[280px] sm:max-w-xs rounded-xl overflow-hidden border border-border bg-black/40 shadow-xs">
          {signedUrl ? (
            <div className="relative cursor-pointer" onClick={() => setLightboxOpen(true)}>
              <video
                src={signedUrl}
                preload="metadata"
                className="max-h-56 w-auto object-cover rounded-t-xl bg-black"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover/att:bg-black/20 transition-colors">
                <div className="h-12 w-12 rounded-full bg-emerald-600/90 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg transition-transform group-hover/att:scale-110">
                  <Play className="h-6 w-6 fill-current ml-0.5" />
                </div>
              </div>
            </div>
          ) : (
            <div className="h-36 w-60 flex items-center justify-center bg-muted/40">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-card/95 border-t border-border text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <VideoIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span className="truncate font-medium">{attachment.file_name}</span>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              className="text-muted-foreground hover:text-foreground shrink-0 p-1"
              title="Download video"
            >
              {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {signedUrl && (
          <MediaLightbox
            open={lightboxOpen}
            onClose={() => setLightboxOpen(false)}
            url={signedUrl}
            type="video"
            fileName={attachment.file_name}
          />
        )}
      </>
    );
  }

  // 3. Image Viewer
  if (isImage) {
    return (
      <>
        <div className="group/att relative inline-block max-w-[280px] sm:max-w-xs rounded-xl overflow-hidden border border-border bg-muted/30 shadow-xs">
          {signedUrl ? (
            <div className="cursor-pointer overflow-hidden" onClick={() => setLightboxOpen(true)}>
              <img
                src={signedUrl}
                alt={attachment.file_name}
                className="max-h-56 w-auto object-cover transition-transform duration-200 group-hover/att:scale-102"
              />
            </div>
          ) : (
            <div className="h-36 w-52 flex items-center justify-center bg-muted/40">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-card/90 border-t border-border text-xs">
            <span className="truncate font-medium">{attachment.file_name}</span>
            <button
              type="button"
              onClick={handleDownload}
              className="text-muted-foreground hover:text-foreground shrink-0 p-1"
              title="Download"
            >
              {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {signedUrl && (
          <MediaLightbox
            open={lightboxOpen}
            onClose={() => setLightboxOpen(false)}
            url={signedUrl}
            type="image"
            fileName={attachment.file_name}
          />
        )}
      </>
    );
  }

  // 4. Document / Generic File
  return (
    <button
      type="button"
      onClick={() => void handleDownload()}
      className="flex items-center gap-2.5 rounded-xl border border-border bg-card hover:bg-accent/50 px-3 py-2 text-left transition-colors max-w-xs shadow-2xs"
    >
      <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
        <FileText className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold truncate">{attachment.file_name}</p>
        <p className="text-[11px] text-muted-foreground">
          {attachmentService.formatFileSize(attachment.file_size)}
        </p>
      </div>
      {downloading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
      ) : (
        <Download className="h-4 w-4 text-muted-foreground hover:text-foreground shrink-0" />
      )}
    </button>
  );
}

export function AttachmentList({
  attachments,
  isMe = false,
}: {
  attachments?: MessageAttachment[];
  isMe?: boolean;
}) {
  if (!attachments || attachments.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {attachments.map((att) => (
        <AttachmentItem key={att.id} attachment={att} isMe={isMe} />
      ))}
    </div>
  );
}

export function PendingAttachmentsBar({
  files,
  onRemove,
}: {
  files: File[];
  onRemove: (index: number) => void;
}) {
  if (files.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 px-3 pt-2.5 pb-1 border-b border-border/60 bg-muted/20">
      {files.map((file, idx) => {
        const isVid = file.type.startsWith('video/');
        const isImg = file.type.startsWith('image/');
        const isAud = file.type.startsWith('audio/');
        return (
          <div
            key={`${file.name}-${idx}`}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-xs shadow-2xs"
          >
            {isVid ? (
              <VideoIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            ) : isImg ? (
              <ImageIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            ) : (
              <FileText className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            )}
            <span className="max-w-[150px] truncate font-medium">{file.name}</span>
            <span className="text-[10px] text-muted-foreground">
              ({attachmentService.formatFileSize(file.size)})
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-4 w-4 ml-0.5 text-muted-foreground hover:text-destructive"
              onClick={() => onRemove(idx)}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
