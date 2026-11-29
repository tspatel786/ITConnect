import React from 'react';
import { X, Download, ZoomIn, ZoomOut, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MediaLightboxProps {
  open: boolean;
  onClose: () => void;
  url: string;
  type: 'image' | 'video';
  fileName?: string;
}

export function MediaLightbox({ open, onClose, url, type, fileName }: MediaLightboxProps) {
  const [scale, setScale] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);

  if (!open || !url) return null;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || (type === 'video' ? 'video.mp4' : 'image.jpg');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-black/40 backdrop-blur-md border-b border-white/10 shrink-0">
        <div className="truncate max-w-sm sm:max-w-md">
          <p className="text-sm font-semibold truncate">{fileName || (type === 'video' ? 'Video Player' : 'Photo Viewer')}</p>
        </div>

        <div className="flex items-center gap-1">
          {type === 'image' && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-white/80 hover:text-white hover:bg-white/10"
                onClick={() => setScale((s) => Math.min(s + 0.25, 3))}
                title="Zoom In"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-white/80 hover:text-white hover:bg-white/10"
                onClick={() => setScale((s) => Math.max(s - 0.25, 0.5))}
                title="Zoom Out"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-white/80 hover:text-white hover:bg-white/10"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate"
              >
                <RotateCw className="h-4 w-4" />
              </Button>
            </>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-white/80 hover:text-white hover:bg-white/10"
            onClick={handleDownload}
            title="Download"
          >
            <Download className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-white/80 hover:text-white hover:bg-white/10 ml-2"
            onClick={onClose}
            title="Close"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Main View Area */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 overflow-hidden relative">
        {type === 'video' ? (
          <video
            src={url}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-lg shadow-2xl object-contain"
          />
        ) : (
          <img
            src={url}
            alt={fileName || 'Photo'}
            style={{
              transform: `scale(${scale}) rotate(${rotation}deg)`,
              transition: 'transform 0.15s ease-out',
            }}
            className="max-h-full max-w-full object-contain cursor-grab active:cursor-grabbing select-none"
          />
        )}
      </div>
    </div>
  );
}
