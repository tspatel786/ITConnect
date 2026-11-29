import React from 'react';
import { Trash2, AlertCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface WhatsAppDeleteModalProps {
  open: boolean;
  onClose: () => void;
  isSender: boolean;
  onDeleteForEveryone: () => void;
  onDeleteForMe: () => void;
}

export function WhatsAppDeleteModal({
  open,
  onClose,
  isSender,
  onDeleteForEveryone,
  onDeleteForMe,
}: WhatsAppDeleteModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md p-6">
        <DialogHeader className="space-y-2">
          <div className="h-10 w-10 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mb-1">
            <Trash2 className="h-5 w-5" />
          </div>
          <DialogTitle className="text-base font-semibold">Delete message?</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {isSender
              ? 'You can delete this message for everyone in this chat or delete it only from your device.'
              : 'Delete this message from your device? Others in the chat will still be able to see it.'}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-4">
          <Button
            type="button"
            variant="outline"
            className="sm:order-1"
            onClick={onClose}
          >
            Cancel
          </Button>

          <Button
            type="button"
            variant="secondary"
            className="sm:order-2"
            onClick={() => {
              onDeleteForMe();
              onClose();
            }}
          >
            Delete for me
          </Button>

          {isSender && (
            <Button
              type="button"
              variant="destructive"
              className="sm:order-3"
              onClick={() => {
                onDeleteForEveryone();
                onClose();
              }}
            >
              Delete for everyone
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
