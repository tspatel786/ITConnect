import { create } from 'zustand';
import type { Organization, Workspace } from '@/types';

export interface WorkspaceState {
  currentOrg: Organization | null;
  currentWorkspace: Workspace | null;
  organizations: Organization[];
  workspaces: Workspace[];
  isLoading: boolean;
  setCurrentOrg: (org: Organization | null) => void;
  setCurrentWorkspace: (workspace: Workspace | null) => void;
  setOrganizations: (organizations: Organization[]) => void;
  setWorkspaces: (workspaces: Workspace[]) => void;
  setLoading: (loading: boolean) => void;
  switchOrganization: (org: Organization) => void;
  switchWorkspace: (workspace: Workspace) => void;
  reset: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>()((set) => ({
  currentOrg: null,
  currentWorkspace: null,
  organizations: [],
  workspaces: [],
  isLoading: false,
  setCurrentOrg: (currentOrg) => set({ currentOrg }),
  setCurrentWorkspace: (currentWorkspace) => set({ currentWorkspace }),
  setOrganizations: (organizations) => set({ organizations }),
  setWorkspaces: (workspaces) => set({ workspaces }),
  setLoading: (isLoading) => set({ isLoading }),
  switchOrganization: (currentOrg) => set({ currentOrg, currentWorkspace: null, workspaces: [] }),
  switchWorkspace: (currentWorkspace) => set({ currentWorkspace }),
  reset: () =>
    set({
      currentOrg: null,
      currentWorkspace: null,
      organizations: [],
      workspaces: [],
      isLoading: false,
    }),
}));
