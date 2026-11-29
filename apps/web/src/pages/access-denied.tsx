import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AccessDeniedPageProps {
  message?: string;
  actionText?: string;
  onAction?: () => void;
}

export function AccessDeniedPage({
  message = "You don't have permission to access this page or resource.",
  actionText,
  onAction,
}: AccessDeniedPageProps) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-4">
      <div className="max-w-md w-full bg-card border border-border rounded-xl shadow-lg p-8 text-center space-y-5">
        <div className="h-16 w-16 rounded-3xl bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="h-8 w-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            403 - Access Denied
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {message}
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            onClick={() => (onAction ? onAction() : navigate(-1))}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            {actionText || 'Go Back'}
          </Button>
          <Button onClick={() => navigate('/')} className="gap-1.5">
            <Home className="h-4 w-4" />
            Go to Home
          </Button>
        </div>
      </div>
    </div>
  );
}
