import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import {
  Network,
  Plus,
  Users,
  Crown,
  Trash2,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  departmentService,
  type DepartmentWithDetails,
  type DepartmentMemberWithProfile,
} from '@/services/department.service';
import {
  workspaceService,
  type WorkspaceMemberWithProfile,
} from '@/services/workspace.service';
import { CreateDepartmentModal } from '@/components/modals/create-department-modal';

export function DepartmentsPage() {
  const { workspaceId } = useParams<{ workspaceId: string }>();

  const [departments, setDepartments] = useState<DepartmentWithDetails[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMemberWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // Department Members modal
  const [activeDept, setActiveDept] = useState<DepartmentWithDetails | null>(null);
  const [deptMembers, setDeptMembers] = useState<DepartmentMemberWithProfile[]>([]);
  const [loadingDeptMembers, setLoadingDeptMembers] = useState(false);
  const [addMemberUserId, setAddMemberUserId] = useState('');
  const [addMemberRole, setAddMemberRole] = useState<'head' | 'member'>('member');

  const loadData = async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const [depts, members] = await Promise.all([
        departmentService.getDepartments(workspaceId),
        workspaceService.getWorkspaceMembers(workspaceId),
      ]);
      setDepartments(depts);
      setWorkspaceMembers(members);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [workspaceId]);

  const handleOpenDeptMembers = async (dept: DepartmentWithDetails) => {
    setActiveDept(dept);
    setLoadingDeptMembers(true);
    try {
      const members = await departmentService.getDepartmentMembers(dept.id);
      setDeptMembers(members);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load department members');
    } finally {
      setLoadingDeptMembers(false);
    }
  };

  const handleAddMemberToDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDept || !addMemberUserId) return;

    try {
      await departmentService.addDepartmentMember(
        activeDept.id,
        addMemberUserId,
        addMemberRole
      );
      toast.success('Member assigned to department');
      setAddMemberUserId('');
      const updated = await departmentService.getDepartmentMembers(activeDept.id);
      setDeptMembers(updated);
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign member');
    }
  };

  const handleRemoveDeptMember = async (userId: string) => {
    if (!activeDept) return;
    try {
      await departmentService.removeDepartmentMember(activeDept.id, userId);
      toast.success('Member removed from department');
      setDeptMembers((prev) => prev.filter((m) => m.user_id !== userId));
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove member');
    }
  };

  const handleDeleteDepartment = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete the "${name}" department?`)) return;
    try {
      await departmentService.deleteDepartment(id);
      toast.success('Department deleted');
      setDepartments((prev) => prev.filter((d) => d.id !== id));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete department');
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Departments</h1>
          <p className="text-muted-foreground text-sm">
            Structure your organization into focused functional units and assign department heads.
          </p>
        </div>
        <Button onClick={() => setCreateModalOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Create Department
        </Button>
      </div>

      <Separator />

      {departments.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent className="space-y-3">
            <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Network className="h-6 w-6" />
            </div>
            <h3 className="font-semibold text-lg">No departments created yet</h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Departments help route questions, organize channels, and structure reporting lines.
            </p>
            <Button onClick={() => setCreateModalOpen(true)} className="gap-2 mt-2">
              <Plus className="h-4 w-4" />
              Add First Department
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {departments.map((dept) => (
            <Card key={dept.id} className="hover:border-primary/50 transition-colors">
              <CardHeader className="pb-3 flex flex-row items-start justify-between">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Network className="h-5 w-5 text-primary" />
                    {dept.name}
                  </CardTitle>
                  <CardDescription className="line-clamp-2 mt-1">
                    {dept.description || 'No description provided'}
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={() => handleDeleteDepartment(dept.id, dept.name)}
                  title="Delete department"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Users className="h-4 w-4" />
                    <span>{dept.member_count} members</span>
                  </div>
                  {dept.head && (
                    <div className="flex items-center gap-1.5 text-foreground font-medium">
                      <Crown className="h-3.5 w-3.5 text-amber-500" />
                      <span>Head: {dept.head.full_name}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={() => handleOpenDeptMembers(dept)}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Manage Members
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Department Modal */}
      {workspaceId && (
        <CreateDepartmentModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          workspaceId={workspaceId}
          members={workspaceMembers}
          onCreated={loadData}
        />
      )}

      {/* Manage Members in Department Modal */}
      {activeDept && (
        <Dialog open={!!activeDept} onOpenChange={(val) => !val && setActiveDept(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Network className="h-5 w-5 text-primary" />
                {activeDept.name} Members
              </DialogTitle>
              <DialogDescription>
                Assign or remove workspace members in this department.
              </DialogDescription>
            </DialogHeader>

            {/* Add Member Form */}
            <form onSubmit={handleAddMemberToDept} className="space-y-3 pt-2">
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Add Team Member</label>
                  <Select value={addMemberUserId} onValueChange={(val) => setAddMemberUserId(val)}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Choose team member" />
                    </SelectTrigger>
                    <SelectContent>
                      {workspaceMembers
                        .filter((wm) => !deptMembers.some((dm) => dm.user_id === wm.user_id))
                        .map((wm) => (
                          <SelectItem key={wm.user_id} value={wm.user_id}>
                            {wm.profile?.full_name || wm.user_id}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="w-28 space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Role</label>
                  <Select
                    value={addMemberRole}
                    onValueChange={(val) => setAddMemberRole(val as 'head' | 'member')}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="member">Member</SelectItem>
                      <SelectItem value="head">Head</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Button type="submit" size="sm" className="h-9 px-3 gap-1" disabled={!addMemberUserId}>
                  <UserPlus className="h-4 w-4" />
                  Assign
                </Button>
              </div>
            </form>

            <Separator className="my-2" />

            {/* Current Members List */}
            <div className="max-h-60 overflow-y-auto divide-y divide-border pr-1">
              {loadingDeptMembers ? (
                <div className="flex justify-center p-4">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : deptMembers.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  No members assigned to this department yet.
                </p>
              ) : (
                deptMembers.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={m.profile?.avatar_url || ''} />
                        <AvatarFallback className="text-xs">
                          {m.profile?.full_name?.substring(0, 2).toUpperCase() || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="text-sm font-medium flex items-center gap-1.5">
                          {m.profile?.full_name || 'Member'}
                          {m.role === 'head' && (
                            <Badge className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 text-[10px] py-0 gap-1">
                              <Crown className="h-2.5 w-2.5" />
                              Head
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:bg-destructive/10"
                      onClick={() => handleRemoveDeptMember(m.user_id)}
                      title="Remove from department"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button onClick={() => setActiveDept(null)}>Done</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
