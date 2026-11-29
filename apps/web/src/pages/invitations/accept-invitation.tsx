import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, ArrowRight, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { invitationService, type InvitationWithDetails } from '@/services/invitation.service';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function AcceptInvitationPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated, isInitialized } = useAuth();
  const { fetchOrganizations } = useWorkspaceStore();

  const [invitation, setInvitation] = useState<InvitationWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    const checkToken = async () => {
      setLoading(true);
      setError(null);
      try {
        const inv = await invitationService.getInvitationByToken(token);
        if (!inv) {
          setError('This invitation link is invalid or has already been used.');
        } else {
          setInvitation(inv);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to retrieve invitation.');
      } finally {
        setLoading(false);
      }
    };

    checkToken();
  }, [token]);

  const handleAccept = async () => {
    if (!token || !user) return;
    setAccepting(true);
    try {
      const result = await invitationService.acceptInvitation(token, user.id);
      toast.success('Welcome to the organization!');
      await fetchOrganizations(user.id);

      if (result.workspaceId) {
        navigate(`/w/${result.workspaceId}`);
      } else {
        navigate('/');
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to accept invitation');
      setAccepting(false);
    }
  };

  if (loading || !isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !invitation) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full text-center py-6">
          <CardHeader className="space-y-3">
            <div className="h-12 w-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle>Invitation Expired or Invalid</CardTitle>
            <CardDescription>
              {error || 'This invitation is no longer active.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center">
            <Button onClick={() => navigate('/login')}>Return to Login</Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const orgName = invitation.organization?.name || 'Organization';
  const inviterName = invitation.inviter?.full_name || 'A team member';

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="max-w-md w-full shadow-lg border-primary/20">
        <CardHeader className="text-center space-y-3 pb-4">
          <div className="h-14 w-14 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center mx-auto text-xl font-bold shadow-md shadow-primary/20">
            {orgName.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <CardTitle className="text-2xl">Join {orgName}</CardTitle>
            <CardDescription className="text-sm mt-1">
              <strong>{inviterName}</strong> has invited you to collaborate on ITConnect.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="p-4 rounded-lg bg-muted/50 border border-border space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Invited Email:</span>
              <span className="font-mono font-medium">{invitation.email}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Assigned Role:</span>
              <Badge variant="outline" className="capitalize text-xs">
                {invitation.role}
              </Badge>
            </div>
            {invitation.workspace && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Initial Workspace:</span>
                <span className="font-medium text-foreground">{invitation.workspace.name}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
            <ShieldCheck className="h-4 w-4 text-green-500 shrink-0" />
            <span>Multi-tenant data isolation and role-based access control enabled.</span>
          </div>
        </CardContent>

        <CardFooter className="flex-col gap-2 pt-2">
          {isAuthenticated ? (
            <Button onClick={handleAccept} disabled={accepting} className="w-full gap-2 py-5 text-base">
              {accepting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Joining {orgName}...
                </>
              ) : (
                <>
                  Accept & Join Workspace
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          ) : (
            <div className="w-full space-y-2">
              <Button
                className="w-full py-5 text-base"
                onClick={() =>
                  navigate(`/register?invite=${token}&email=${encodeURIComponent(invitation.email)}`)
                }
              >
                Create Account to Accept
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => navigate(`/login?invite=${token}`)}
              >
                Sign In with Existing Account
              </Button>
            </div>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
