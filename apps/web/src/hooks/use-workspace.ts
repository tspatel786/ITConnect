import { useWorkspaceStore } from '@/stores/workspace-store';

export function useWorkspace() {
  const currentOrg = useWorkspaceStore((state) => state.currentOrg);
  const currentWorkspace = useWorkspaceStore((state) => state.currentWorkspace);
  const organizations = useWorkspaceStore((state) => state.organizations);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const isLoading = useWorkspaceStore((state) => state.isLoading);

  const setCurrentOrg = useWorkspaceStore((state) => state.setCurrentOrg);
  const setCurrentWorkspace = useWorkspaceStore((state) => state.setCurrentWorkspace);
  const setOrganizations = useWorkspaceStore((state) => state.setOrganizations);
  const setWorkspaces = useWorkspaceStore((state) => state.setWorkspaces);
  const switchOrganization = useWorkspaceStore((state) => state.switchOrganization);
  const switchWorkspace = useWorkspaceStore((state) => state.switchWorkspace);

  return {
    currentOrg,
    currentWorkspace,
    organizations,
    workspaces,
    isLoading,
    setCurrentOrg,
    setCurrentWorkspace,
    setOrganizations,
    setWorkspaces,
    switchOrganization,
    switchWorkspace,
  };
}
