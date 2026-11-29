import React, { useState } from 'react';
import { Network, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { departmentService } from '@/services/department.service';
import type { WorkspaceMemberWithProfile } from '@/services/workspace.service';

interface CreateDepartmentModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  members?: WorkspaceMemberWithProfile[];
  onCreated?: () => void;
}

export function CreateDepartmentModal({
  open,
  onClose,
  workspaceId,
  members = [],
  onCreated,
}: CreateDepartmentModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [headUserId, setHeadUserId] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Please enter a department name');
      return;
    }

    setLoading(true);
    try {
      const dept = await departmentService.createDepartment({
        workspaceId,
        name: name.trim(),
        description: description.trim() || null,
      });

      // If a head was selected, add them as head
      if (headUserId) {
        await departmentService.addDepartmentMember(dept.id, headUserId, 'head');
      }

      toast.success(`Department "${dept.name}" created!`);
      setName('');
      setDescription('');
      setHeadUserId('');
      onClose();
      if (onCreated) onCreated();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create department';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !val && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>Create Department</DialogTitle>
              <DialogDescription>
                Organize team members into functional departments (e.g. Frontend, DevOps, Sales).
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="dept-name">Department Name</Label>
            <Input
              id="dept-name"
              placeholder="e.g. Infrastructure, Growth, Support"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dept-desc">Description (Optional)</Label>
            <Textarea
              id="dept-desc"
              placeholder="Brief description of department responsibilities"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>

          {members.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="dept-head">Department Head (Optional)</Label>
              <Select value={headUserId} onValueChange={(val) => setHeadUserId(val)}>
                <SelectTrigger id="dept-head">
                  <SelectValue placeholder="Select team member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">None assigned</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                      {m.profile?.full_name || m.user_id} ({m.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="gap-2">
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Department'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
