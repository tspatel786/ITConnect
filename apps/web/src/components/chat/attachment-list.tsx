import { useEffect, useState } from 'react';
import { Download, FileText, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { MessageAttachment } from '@/types';
import { attachmentService } from '@/services/attachment.service';
import { Button } from '@/components/ui/button';

function AttachmentItem({ attachment }: { attachment: MessageAttachment }) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const isImage = attachment.file_type.startsWith('image/');

  useEffect(() => {
    if (!isImage) return;
    let active = true;
    attachmentService
      .getSignedUrl(attachment.file_url)
      .then((url) => {
        if (active) setSignedUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [attachment.file_url, isImage]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await attachmentService.downloadAttachment(attachment);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to download file');
    } finally {
      setDownloading(false);
    }
  };

  if (isImage && signedUrl) {
    return (
      <div className="group/att relative inline-block max-w-xs rounded-lg overflow-hidden border border-border bg-muted/30">
        <a href={signedUrl} target="_blank" rel="noopener noreferrer">
          <img
            src={signedUrl}
            alt={attachment.file_name}
            className="max-h-56 w-auto object-cover"
          />
        </a>
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-card/90 border-t border-border text-xs">
          <span className="truncate font-medium">{attachment.file_name}</span>
          <button
            type="button"
            onClick={handleDownload}
            className="text-muted-foreground hover:text-foreground shrink-0"
            title="Download"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      className="flex items-center gap-2.5 rounded-lg border border-border bg-card hover:bg-accent/50 px-3 py-2 text-left transition-colors max-w-xs"
    >
      <div className="h-8 w-8 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
        {isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium truncate">{attachment.file_name}</p>
        <p className="text-[11px] text-muted-foreground">
          {attachmentService.formatFileSize(attachment.file_size)}
        </p>
      </div>
      {downloading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
      ) : (
        <Download className="h-4 w-4 text-muted-foreground shrink-0" />
      )}
    </button>
  );
}

export function AttachmentList({ attachments }: { attachments?: MessageAttachment[] }) {
  if (!attachments || attachments.length === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {attachments.map((att) => (
        <AttachmentItem key={att.id} attachment={att} />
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
      {files.map((file, idx) => (
        <div
          key={`${file.name}-${idx}`}
          className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs"
        >
          <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="max-w-[160px] truncate font-medium">{file.name}</span>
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
      ))}
    </div>
  );
}
