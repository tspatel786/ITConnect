import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  CreditCard,
  Settings,
  ShieldAlert,
  ArrowLeft,
  Bell,
  Sun,
  Moon,
  LogOut,
  User as UserIcon,
  Menu,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useUIStore } from '@/stores/ui-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { authService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, profile } = useAuth();
  const { theme, setTheme } = useUIStore();
  const { currentOrg, currentWorkspace, workspaces, fetchOrganizations, setCurrentOrg } =
    useWorkspaceStore();

  useEffect(() => {
    if (user?.id) {
      void fetchOrganizations(user.id).then((orgs) => {
        if (orgs && orgs.length > 0 && !useWorkspaceStore.getState().currentOrg) {
          setCurrentOrg(orgs[0]);
        }
      });
    }
  }, [user?.id, fetchOrganizations, setCurrentOrg]);

  // Close mobile drawer on route navigation
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await authService.signOut();
      navigate('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const navItems = [
    { label: 'Dashboard', icon: LayoutDashboard, path: '/admin' },
    { label: 'Users', icon: Users, path: '/admin/users' },
    { label: 'Organizations', icon: Building2, path: '/admin/organizations' },
    { label: 'Workspaces', icon: Briefcase, path: '/admin/workspaces' },
    { label: 'Plans & Billing', icon: CreditCard, path: '/admin/billing' },
    { label: 'Settings', icon: Settings, path: '/admin/settings' },
    { label: 'Audit Logs', icon: ShieldAlert, path: '/admin/audit-logs' },
  ];

  const getInitials = (name?: string | null) => {
    if (!name) return 'A';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100">
      {/* Brand header */}
      <div className="h-14 border-b border-slate-800 px-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white shadow-sm">
            IT
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight truncate max-w-[140px]">
              {currentOrg?.name || 'ITConnect'}
            </div>
            <div className="text-[10px] text-indigo-400 font-semibold uppercase tracking-wider">
              Admin Console
            </div>
          </div>
        </div>
      </div>

      {/* Back to App button */}
      <div className="p-3 border-b border-slate-800">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const wsId = currentWorkspace?.id || workspaces[0]?.id || 'default';
            navigate(`/w/${wsId}`);
          }}
          className="w-full justify-start text-xs text-slate-300 hover:text-white hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-2" />
          Back to Workspace
        </Button>
      </div>

      {/* Navigation list */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                isActive
                  ? 'bg-indigo-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer User Profile */}
      <div className="p-3 border-t border-slate-800 bg-slate-900/50">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8 border border-slate-700">
            <AvatarImage src={profile?.avatar_url || ''} />
            <AvatarFallback className="bg-indigo-900 text-indigo-200 text-xs">
              {getInitials(profile?.full_name || user?.email)}
            </AvatarFallback>
          </Avatar>
          <div className="overflow-hidden flex-1">
            <div className="text-xs font-medium text-slate-200 truncate">
              {profile?.full_name || 'Admin'}
            </div>
            <div className="text-[10px] text-slate-400 truncate">{user?.email}</div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop Admin Sidebar */}
      <aside className="w-64 border-r border-border bg-slate-950 text-slate-100 hidden md:flex flex-col shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (Sheet) */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="p-0 w-72 bg-slate-950 text-slate-100 border-slate-800">
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Main Admin Content Column */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-14 border-b border-border bg-card px-4 sm:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden h-9 w-9 -ml-2 text-foreground"
              onClick={() => setMobileMenuOpen(true)}
              title="Open Navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="text-sm font-semibold text-foreground truncate">
              System Administration
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <Bell className="h-4 w-4 text-muted-foreground" />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-9 w-9 rounded-full p-0">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xs">
                      {getInitials(profile?.full_name || user?.email)}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52" align="end">
                <DropdownMenuItem onSelect={() => navigate('/w/default/settings/profile')}>
                  <UserIcon className="h-4 w-4 mr-2" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
                  <span>Toggle Theme</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout} className="text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Admin Page Content */}
        <main className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-50 dark:bg-slate-900/30">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
