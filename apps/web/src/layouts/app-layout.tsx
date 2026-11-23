import React from 'react';
import { Outlet, Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  Hash,
  Plus,
  ChevronDown,
  User as UserIcon,
  Settings,
  LogOut,
  Sun,
  Moon,
  Users,
  MessageSquare,
  Building2,
  Folder,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useWorkspace } from '@/hooks/use-workspace';
import { useUIStore } from '@/stores/ui-store';
import { authService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const { user, profile } = useAuth();
  const { currentOrg, currentWorkspace, organizations } = useWorkspace();
  const {
    sidebarCollapsed,
    mobileSidebarOpen,
    toggleMobileSidebar,
    setMobileSidebarOpen,
    theme,
    setTheme,
  } = useUIStore();

  const handleLogout = async () => {
    try {
      await authService.signOut();
      navigate('/login');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const getInitials = (name?: string | null) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  // Mock channels, DMs, groups data for navigation chrome
  const channels = [
    { id: 'general', name: 'general', unread: 2 },
    { id: 'random', name: 'random', unread: 0 },
    { id: 'engineering', name: 'engineering', unread: 5 },
    { id: 'announcements', name: 'announcements', unread: 0 },
  ];

  const directMessages = [
    { id: 'dm-1', name: 'Sarah Connor', status: 'online', avatar: '' },
    { id: 'dm-2', name: 'John Doe', status: 'away', avatar: '' },
    { id: 'dm-3', name: 'Alex Rivera', status: 'offline', avatar: '' },
  ];

  const groups = [
    { id: 'grp-1', name: 'Core Team' },
    { id: 'grp-2', name: 'Product Launch' },
  ];

  const currentWorkspaceName = currentWorkspace?.name || 'Workspace';
  const currentOrgName = currentOrg?.name || 'Acme Corp';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
      {/* Org switcher */}
      <div className="p-3 border-b border-sidebar-border">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between h-12 px-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <div className="flex items-center gap-2 overflow-hidden text-left">
                <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs shrink-0">
                  {currentOrgName.substring(0, 2).toUpperCase()}
                </div>
                <div className="truncate">
                  <div className="font-semibold text-sm truncate">{currentOrgName}</div>
                  <div className="text-xs text-muted-foreground truncate">{currentWorkspaceName}</div>
                </div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-64" align="start">
            <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
              Organizations
            </div>
            {organizations.length > 0 ? (
              organizations.map((org) => (
                <DropdownMenuItem key={org.id} onSelect={() => navigate(`/w/${workspaceId}`)}>
                  <Building2 className="h-4 w-4 mr-2" />
                  <span className="truncate">{org.name}</span>
                </DropdownMenuItem>
              ))
            ) : (
              <DropdownMenuItem onSelect={() => {}}>
                <Building2 className="h-4 w-4 mr-2" />
                <span>{currentOrgName}</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/admin')}>
              <Settings className="h-4 w-4 mr-2" />
              <span>Admin Center</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Navigation items */}
      <ScrollArea className="flex-1 px-3 py-2 space-y-4">
        {/* Channels Section */}
        <div>
          <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
            <span>Channels</span>
            <Button variant="ghost" size="icon" className="h-5 w-5 hover:bg-sidebar-accent">
              <Plus className="h-3 w-3" />
            </Button>
          </div>
          <div className="mt-1 space-y-0.5">
            {channels.map((ch) => {
              const active = location.pathname.includes(`/channels/${ch.id}`);
              return (
                <Link
                  key={ch.id}
                  to={`/w/${workspaceId || 'default'}/channels/${ch.id}`}
                  className={cn(
                    'flex items-center justify-between px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                    active
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                      : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                  )}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Hash className="h-4 w-4 shrink-0 opacity-70" />
                    <span className="truncate">{ch.name}</span>
                  </div>
                  {ch.unread > 0 && (
                    <Badge variant="default" className="h-4 px-1 text-[10px]">
                      {ch.unread}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Direct Messages Section */}
        <div className="pt-2">
          <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
            <span>Direct Messages</span>
            <Button variant="ghost" size="icon" className="h-5 w-5 hover:bg-sidebar-accent">
              <Plus className="h-3 w-3" />
            </Button>
          </div>
          <div className="mt-1 space-y-0.5">
            {directMessages.map((dm) => {
              const active = location.pathname.includes(`/messages/${dm.id}`);
              return (
                <Link
                  key={dm.id}
                  to={`/w/${workspaceId || 'default'}/messages/${dm.id}`}
                  className={cn(
                    'flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors',
                    active
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                      : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                  )}
                >
                  <div className="relative">
                    <Avatar className="h-5 w-5">
                      <AvatarImage src={dm.avatar} />
                      <AvatarFallback className="text-[9px]">{getInitials(dm.name)}</AvatarFallback>
                    </Avatar>
                    <span
                      className={cn(
                        'absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-sidebar',
                        dm.status === 'online'
                          ? 'bg-emerald-500'
                          : dm.status === 'away'
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                      )}
                    />
                  </div>
                  <span className="truncate">{dm.name}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Groups Section */}
        <div className="pt-2">
          <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-muted-foreground tracking-wider uppercase">
            <span>Groups</span>
            <Button variant="ghost" size="icon" className="h-5 w-5 hover:bg-sidebar-accent">
              <Plus className="h-3 w-3" />
            </Button>
          </div>
          <div className="mt-1 space-y-0.5">
            {groups.map((grp) => (
              <div
                key={grp.id}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground cursor-pointer"
              >
                <Users className="h-4 w-4 shrink-0 opacity-70" />
                <span className="truncate">{grp.name}</span>
              </div>
            ))}
          </div>
        </div>
      </ScrollArea>

      {/* Current User Card at bottom */}
      <div className="p-3 border-t border-sidebar-border bg-sidebar/50">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="w-full justify-between h-12 px-2 hover:bg-sidebar-accent"
            >
              <div className="flex items-center gap-2 overflow-hidden text-left">
                <div className="relative">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={profile?.avatar_url || ''} />
                    <AvatarFallback className="text-xs">
                      {getInitials(profile?.full_name || user?.email)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-background" />
                </div>
                <div className="truncate">
                  <div className="font-medium text-sm truncate">
                    {profile?.full_name || user?.email?.split('@')[0] || 'User'}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {profile?.status_message || 'Online'}
                  </div>
                </div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="start">
            <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/profile`)}>
              <UserIcon className="h-4 w-4 mr-2" />
              <span>Edit Profile</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
              <span>Toggle Theme</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive">
              <LogOut className="h-4 w-4 mr-2" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden md:block transition-all duration-200 shrink-0',
          sidebarCollapsed ? 'w-18' : 'w-72'
        )}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile drawer / sheet */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="left" className="p-0 w-72">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation Menu</SheetTitle>
          </SheetHeader>
          {renderSidebarContent()}
        </SheetContent>
      </Sheet>

      {/* Main app column */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top Header h-14 */}
        <header className="h-14 border-b border-border bg-card px-4 flex items-center justify-between gap-4 shrink-0 z-10">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={toggleMobileSidebar}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Link to={`/w/${workspaceId || 'default'}`} className="hover:underline">
                {currentWorkspaceName}
              </Link>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex-1 max-w-md mx-4 hidden sm:block">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search messages, channels, files... (Ctrl+K)"
                className="pl-9 h-9 text-xs bg-muted/50 border-input/60 focus:bg-background"
              />
            </div>
          </div>

          {/* Header Right Action icons */}
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="relative h-9 w-9">
              <Bell className="h-4 w-4 text-muted-foreground" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-destructive" />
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
              <DropdownMenuContent className="w-56" align="end">
                <div className="px-2 py-1.5">
                  <p className="text-sm font-semibold">{profile?.full_name || 'User'}</p>
                  <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate(`/w/${workspaceId || 'default'}/settings/profile`)}>
                  <UserIcon className="h-4 w-4 mr-2" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/admin')}>
                  <Settings className="h-4 w-4 mr-2" />
                  <span>Admin Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? <Sun className="h-4 w-4 mr-2" /> : <Moon className="h-4 w-4 mr-2" />}
                  <span>Toggle Theme</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4 mr-2" />
                  <span>Log out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-auto bg-background">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
