import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-background">
      <div className="h-20 w-20 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-6">
        <FileQuestion className="h-10 w-10" />
      </div>
      <h1 className="text-6xl font-extrabold tracking-tight text-foreground">404</h1>
      <h2 className="text-xl font-semibold text-foreground mt-2">Page Not Found</h2>
      <p className="text-sm text-muted-foreground mt-2 max-w-sm">
        The channel, message thread, or workspace page you are looking for doesn’t exist or has been moved.
      </p>
      <div className="mt-6">
        <Link to="/w/default">
          <Button>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
