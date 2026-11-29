import React, { useState } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  Building2,
  Users,
  CreditCard,
  FileText,
  Settings,
  AlertOctagon,
  LogOut,
  Sun,
  Moon,
  Menu,
  ArrowLeft,
  Activity,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useUIStore } from '@/stores/ui-store';
import { authService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

export function SuperAdminLayout() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, setTheme } = useUIStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'Platform Overview', path: '/super-admin', icon: Activity, exact: true },
    { label: 'Organizations', path: '/super-admin/organizations', icon: Building2 },
    { label: 'Global Users', path: '/super-admin/users', icon: Users },
    { label: 'Plans & Limits', path: '/super-admin/billing', icon: CreditCard },
    { label: 'Platform Audit', path: '/super-admin/audit-logs', icon: FileText },
    { label: 'System Settings', path: '/super-admin/settings', icon: Settings },
    { label: 'Abuse Reports', path: '/super-admin/reports', icon: AlertOctagon },
  ];

  const handleLogout = async () => {
    await authService.signOut();
    navigate('/login');
  };

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 border-r border-slate-800">
      {/* Platform Branding */}
      <div className="p-4 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-red-600 text-white flex items-center justify-center font-bold shadow-md shadow-red-950/50">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-sm tracking-wide text-white flex items-center gap-1.5">
              ITConnect
              <Badge variant="destructive" className="text-[10px] px-1 py-0 h-4">SUPER</Badge>
            </div>
            <p className="text-[11px] text-slate-400">Platform Console</p>
          </div>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          Platform Governance
        </div>
        {navItems.map((item) => {
          const active = item.exact
            ? location.pathname === item.path
            : location.pathname.startsWith(item.path);
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                active
                  ? 'bg-red-600 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Switch back to App */}
      <div className="p-3 border-t border-slate-800 space-y-2">
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start text-xs border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white gap-2"
          onClick={() => navigate('/')}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Exit to SaaS App</span>
        </Button>

        <div className="flex items-center justify-between px-2 pt-1 text-xs text-slate-400">
          <span className="truncate">{profile?.full_name || user?.email}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-slate-400 hover:text-red-400 hover:bg-transparent"
            onClick={handleLogout}
            title="Log out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 flex-col shrink-0">
        {renderSidebar()}
      </aside>

      {/* Mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0 w-64 bg-slate-950 border-r border-slate-800">
          <SheetHeader className="sr-only">
            <SheetTitle>Super Admin Menu</SheetTitle>
          </SheetHeader>
          {renderSidebar()}
        </SheetContent>
      </Sheet>

      {/* Main column */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top bar */}
        <header className="h-14 border-b border-border bg-card px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-medium text-muted-foreground">
                Live Production Platform (Node: luneqznvgoilkadpkjki)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Avatar className="h-8 w-8">
              <AvatarImage src={profile?.avatar_url || ''} />
              <AvatarFallback className="text-xs bg-red-600 text-white font-bold">SA</AvatarFallback>
            </Avatar>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-auto bg-muted/20 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
