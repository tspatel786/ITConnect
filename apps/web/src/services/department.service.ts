import { supabase } from '@/lib/supabase';
import type { Department, DepartmentUpdate, Profile } from '@/types';

export interface CreateDepartmentParams {
  workspaceId: string;
  name: string;
  description?: string | null;
}

export interface DepartmentMemberWithProfile {
  id: string;
  department_id: string;
  user_id: string;
  role: 'head' | 'member';
  joined_at: string;
  profile: Profile;
}

export interface DepartmentWithDetails extends Department {
  member_count: number;
  head?: Profile | null;
}

export const departmentService = {
  async getDepartments(workspaceId: string): Promise<DepartmentWithDetails[]> {
    const { data: depts, error } = await supabase
      .from('departments')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('name', { ascending: true });

    if (error) throw error;
    if (!depts) return [];

    // Fetch members for these departments to calculate counts and heads
    const deptIds = depts.map((d) => d.id);
    if (deptIds.length === 0) return [];

    const { data: members, error: memError } = await supabase
      .from('department_members')
      .select(`
        id,
        department_id,
        user_id,
        role,
        profile:profiles (*)
      `)
      .in('department_id', deptIds);

    if (memError) {
      console.error('Error fetching department members:', memError);
    }

    const membersByDept: Record<string, NonNullable<typeof members>> = {};
    (members || []).forEach((m) => {
      const list = membersByDept[m.department_id] || [];
      list.push(m);
      membersByDept[m.department_id] = list;
    });

    return depts.map((dept) => {
      const deptMembers = membersByDept[dept.id] || [];
      const headMember = deptMembers.find((m) => m.role === 'head');
      return {
        ...dept,
        member_count: deptMembers.length,
        head: (headMember?.profile as unknown as Profile) || null,
      };
    });
  },

  async createDepartment({
    workspaceId,
    name,
    description = null,
  }: CreateDepartmentParams): Promise<Department> {
    const { data, error } = await supabase
      .from('departments')
      .insert({
        workspace_id: workspaceId,
        name,
        description,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async updateDepartment(id: string, updates: DepartmentUpdate): Promise<Department> {
    const { data, error } = await supabase
      .from('departments')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteDepartment(id: string): Promise<void> {
    const { error } = await supabase.from('departments').delete().eq('id', id);
    if (error) throw error;
  },

  async getDepartmentMembers(departmentId: string): Promise<DepartmentMemberWithProfile[]> {
    const { data, error } = await supabase
      .from('department_members')
      .select(`
        id,
        department_id,
        user_id,
        role,
        joined_at,
        profile:profiles (*)
      `)
      .eq('department_id', departmentId)
      .order('joined_at', { ascending: true });

    if (error) throw error;

    return (data || []).map((item) => ({
      id: item.id,
      department_id: item.department_id,
      user_id: item.user_id,
      role: item.role as 'head' | 'member',
      joined_at: item.joined_at,
      profile: item.profile as unknown as Profile,
    }));
  },

  async addDepartmentMember(
    departmentId: string,
    userId: string,
    role: 'head' | 'member' = 'member'
  ): Promise<void> {
    const { error } = await supabase.from('department_members').insert({
      department_id: departmentId,
      user_id: userId,
      role,
    });

    if (error) throw error;
  },

  async updateDepartmentMemberRole(
    departmentId: string,
    userId: string,
    role: 'head' | 'member'
  ): Promise<void> {
    const { error } = await supabase
      .from('department_members')
      .update({ role })
      .eq('department_id', departmentId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async removeDepartmentMember(departmentId: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('department_members')
      .delete()
      .eq('department_id', departmentId)
      .eq('user_id', userId);

    if (error) throw error;
  },
};
