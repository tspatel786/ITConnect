import { create } from 'zustand';
import { organizationService } from '@/services/organization.service';
import { workspaceService } from '@/services/workspace.service';
import type { Organization, Workspace } from '@/types';

export interface WorkspaceState {
  currentOrg: Organization | null;
  currentWorkspace: Workspace | null;
  organizations: Organization[];
  workspaces: Workspace[];
  isLoading: boolean;
  sidebarUnreadTotal: number;
  setSidebarUnreadTotal: (total: number) => void;
  setCurrentOrg: (org: Organization | null) => void;
  setCurrentWorkspace: (workspace: Workspace | null) => void;
  setOrganizations: (organizations: Organization[]) => void;
  setWorkspaces: (workspaces: Workspace[]) => void;
  setLoading: (loading: boolean) => void;
  switchOrganization: (org: Organization) => void;
  switchOrg: (org: Organization) => void;
  switchWorkspace: (workspace: Workspace) => void;
  fetchOrganizations: (userId: string) => Promise<Organization[]>;
  fetchWorkspaces: (orgId: string) => Promise<Workspace[]>;
  reset: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  currentOrg: null,
  currentWorkspace: null,
  organizations: [],
  workspaces: [],
  isLoading: false,
  sidebarUnreadTotal: 0,
  setSidebarUnreadTotal: (sidebarUnreadTotal) => {
    if (get().sidebarUnreadTotal !== sidebarUnreadTotal) {
      set({ sidebarUnreadTotal });
    }
  },
  setCurrentOrg: (currentOrg) => set({ currentOrg }),
  setCurrentWorkspace: (currentWorkspace) => set({ currentWorkspace }),
  setOrganizations: (organizations) => set({ organizations }),
  setWorkspaces: (workspaces) => set({ workspaces }),
  setLoading: (isLoading) => set({ isLoading }),
  switchOrganization: (currentOrg) => set({ currentOrg, currentWorkspace: null, workspaces: [] }),
  switchOrg: (currentOrg) => set({ currentOrg, currentWorkspace: null, workspaces: [] }),
  switchWorkspace: (currentWorkspace) => set({ currentWorkspace }),
  fetchOrganizations: async (userId: string) => {
    set({ isLoading: true });
    try {
      const organizations = await organizationService.getUserOrganizations(userId);
      set({ organizations });
      return organizations;
    } finally {
      set({ isLoading: false });
    }
  },
  fetchWorkspaces: async (orgId: string) => {
    set({ isLoading: true });
    try {
      const workspaces = await workspaceService.getOrgWorkspaces(orgId);
      set({ workspaces });
      return workspaces;
    } finally {
      set({ isLoading: false });
    }
  },
  reset: () =>
    set({
      currentOrg: null,
      currentWorkspace: null,
      organizations: [],
      workspaces: [],
      isLoading: false,
      sidebarUnreadTotal: 0,
    }),
}));
