import React from 'react';
import { useNavigate } from 'react-router-dom';
import { SearchX, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EntityNotFoundProps {
  entityName?: string;
  description?: string;
  backUrl?: string;
}

export function EntityNotFound({
  entityName = 'Resource',
  description = "This conversation, channel, or workspace doesn't exist or you don't have access to it.",
  backUrl,
}: EntityNotFoundProps) {
  const navigate = useNavigate();

  return (
    <div className="flex-1 h-full flex items-center justify-center p-6 bg-background">
      <div className="max-w-md w-full text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center mx-auto">
          <SearchX className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {entityName} Not Found
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {description}
          </p>
        </div>

        <div className="pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => (backUrl ? navigate(backUrl) : navigate(-1))}
            className="gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Go Back
          </Button>
        </div>
      </div>
    </div>
  );
}
