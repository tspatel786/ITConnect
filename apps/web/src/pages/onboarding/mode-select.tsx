import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircle, Building2, ArrowRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CreateOrganizationModal } from '@/components/modals/create-organization-modal';

export function ModeSelectPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { fetchOrganizations } = useWorkspaceStore();
  const [saving, setSaving] = useState(false);
  const [createOrgOpen, setCreateOrgOpen] = useState(false);

  const handlePersonal = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await supabase
        .from('profiles')
        .update({ account_mode: 'personal', is_personal: true })
        .eq('id', user.id);
      navigate('/personal');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save mode');
    } finally {
      setSaving(false);
    }
  };

  const handleCompany = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const orgs = await fetchOrganizations(user.id);
      if (orgs.length > 0) {
        await supabase
          .from('profiles')
          .update({ account_mode: 'company' })
          .eq('id', user.id);
        navigate('/w/default');
      } else {
        setCreateOrgOpen(true);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">How would you like to use ITConnect?</h1>
          <p className="text-sm text-muted-foreground">
            You can always use both Personal chats and Company workspaces from the same account.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="hover:border-primary/60 transition-colors flex flex-col">
            <CardHeader>
              <div className="h-11 w-11 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-2">
                <MessageCircle className="h-6 w-6" />
              </div>
              <CardTitle>Use Personally</CardTitle>
              <CardDescription>
                Chat 1:1 or in personal groups with friends & contacts — no company needed.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto pt-2">
              <Button className="w-full gap-2" onClick={() => void handlePersonal()} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Continue to Personal Chats
              </Button>
            </CardContent>
          </Card>

          <Card className="hover:border-primary/60 transition-colors flex flex-col">
            <CardHeader>
              <div className="h-11 w-11 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center mb-2">
                <Building2 className="h-6 w-6" />
              </div>
              <CardTitle>Create / Join a Company</CardTitle>
              <CardDescription>
                Set up workspaces, channels, departments, meetings, and team admin controls.
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto pt-2">
              <Button
                variant="outline"
                className="w-full gap-2"
                onClick={() => void handleCompany()}
                disabled={saving}
              >
                <Building2 className="h-4 w-4" />
                Set Up Company Workspace
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <CreateOrganizationModal
        open={createOrgOpen}
        onClose={() => setCreateOrgOpen(false)}
        onCreated={(_orgId, wsId) => navigate(`/w/${wsId}`)}
      />
    </div>
  );
}
