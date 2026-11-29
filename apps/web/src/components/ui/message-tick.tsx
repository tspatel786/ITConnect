import React from 'react';
import { Check, CheckCheck } from 'lucide-react';
import type { ReceiptStatus } from '../../services/message-receipts.service';

interface MessageTickProps {
  status: ReceiptStatus;
  className?: string;
}

/**
 * Shows WhatsApp-style delivery ticks:
 * - sending: clock icon (grey)
 * - sent:    single ✓ (grey)
 * - delivered: double ✓✓ (grey)
 * - read:    double ✓✓ (blue)
 */
export const MessageTick: React.FC<MessageTickProps> = ({ status, className = '' }) => {
  if (status === 'sending') {
    return (
      <span className={`inline-flex items-center ${className}`} title="Sending">
        <svg className="w-3 h-3 text-gray-400 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <circle cx="12" cy="12" r="10" strokeWidth="2" />
          <polyline points="12 6 12 12 16 14" strokeWidth="2" />
        </svg>
      </span>
    );
  }
  if (status === 'sent') {
    return (
      <span className={`inline-flex items-center ${className}`} title="Sent">
        <Check className="w-3 h-3 text-gray-400" />
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span className={`inline-flex items-center ${className}`} title="Delivered">
        <CheckCheck className="w-3 h-3 text-gray-400" />
      </span>
    );
  }
  // read
  return (
    <span className={`inline-flex items-center ${className}`} title="Read">
      <CheckCheck className="w-3 h-3 text-blue-400" />
    </span>
  );
};
