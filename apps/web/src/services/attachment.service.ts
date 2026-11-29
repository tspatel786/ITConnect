import { supabase } from '@/lib/supabase';
import type { MessageAttachment } from '@/types';

const BUCKET = 'message-attachments';
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB (matches storage migration)

export interface UploadedAttachmentResult {
  attachment: MessageAttachment;
}

export const attachmentService = {
  validateFile(file: File): string | null {
    if (file.size > MAX_FILE_SIZE) {
      return `"${file.name}" exceeds the 50 MB upload limit.`;
    }
    return null;
  },

  async uploadForMessage(
    workspaceId: string,
    messageId: string,
    file: File
  ): Promise<MessageAttachment> {
    const err = this.validateFile(file);
    if (err) throw new Error(err);

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${workspaceId}/${messageId}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data, error: insertError } = await supabase
      .from('message_attachments')
      .insert({
        message_id: messageId,
        file_name: file.name,
        file_url: storagePath,
        file_size: file.size,
        file_type: file.type || 'application/octet-stream',
      })
      .select()
      .single();

    if (insertError) throw insertError;
    return data;
  },

  async getAttachmentsForMessages(
    messageIds: string[]
  ): Promise<Record<string, MessageAttachment[]>> {
    if (messageIds.length === 0) return {};

    const { data, error } = await supabase
      .from('message_attachments')
      .select('*')
      .in('message_id', messageIds)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const grouped: Record<string, MessageAttachment[]> = {};
    for (const row of data || []) {
      if (!grouped[row.message_id]) grouped[row.message_id] = [];
      grouped[row.message_id].push(row);
    }
    return grouped;
  },

  async getSignedUrl(storagePath: string, expiresIn = 3600): Promise<string> {
    if (storagePath.startsWith('http://') || storagePath.startsWith('https://')) {
      return storagePath;
    }
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(storagePath, expiresIn);

    if (error || !data?.signedUrl) {
      throw error ?? new Error('Failed to generate signed URL');
    }
    return data.signedUrl;
  },

  async downloadAttachment(attachment: MessageAttachment): Promise<void> {
    const url = await this.getSignedUrl(attachment.file_url);
    const link = document.createElement('a');
    link.href = url;
    link.download = attachment.file_name;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  },
};
