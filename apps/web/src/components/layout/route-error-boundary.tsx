import React from 'react';
import { useRouteError, isRouteErrorResponse } from 'react-router-dom';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function RouteErrorFallback() {
  const error = useRouteError();
  console.error('Route error caught by RouteErrorFallback:', error);

  let message = 'An unexpected routing error occurred.';
  if (isRouteErrorResponse(error)) {
    message = `${error.status} ${error.statusText}: ${error.data || ''}`;
  } else if (error instanceof Error) {
    message = error.message;
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-4">
      <div className="max-w-md w-full bg-card border border-border rounded-xl shadow-lg p-6 text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <AlertTriangle className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Something went wrong
          </h2>
          <p className="text-sm text-muted-foreground">
            We encountered an issue loading this view. You can retry or return to your conversations.
          </p>
        </div>

        {message && (
          <div className="p-3 bg-muted/60 rounded-md text-xs font-mono text-muted-foreground text-left overflow-x-auto max-h-32">
            {message}
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
            className="gap-1.5"
          >
            <RotateCcw className="h-4 w-4" />
            Reload Page
          </Button>
          <Button
            size="sm"
            onClick={() => {
              window.location.href = '/personal';
            }}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Home className="h-4 w-4" />
            Go to Personal Chats
          </Button>
        </div>
      </div>
    </div>
  );
}
