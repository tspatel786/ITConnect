import { createBrowserRouter, Navigate } from 'react-router-dom';

import { AuthLayout } from '@/layouts/auth-layout';
import { AppLayout } from '@/layouts/app-layout';
import { AdminLayout } from '@/layouts/admin-layout';
import { AuthGuard } from '@/routes/auth-guard';

import { LoginPage } from '@/pages/auth/login';
import { RegisterPage } from '@/pages/auth/register';
import { ModeSelectPage } from '@/pages/onboarding/mode-select';
import { PersonalShell, PersonalPlaceholder } from '@/pages/personal/personal-shell';
import { PersonalChatView } from '@/pages/personal/personal-chat-view';
import { VerifyEmailPage } from '@/pages/auth/verify-email';
import { ForgotPasswordPage } from '@/pages/auth/forgot-password';
import { ResetPasswordPage } from '@/pages/auth/reset-password';
import { DashboardPage } from '@/pages/dashboard';
import { ProfileSettingsPage } from '@/pages/settings/profile';
import { OrganizationSettingsPage } from '@/pages/settings/organization-settings';
import { WorkspaceSettingsPage } from '@/pages/settings/workspace-settings';
import { DepartmentsPage } from '@/pages/settings/departments-page';
import { AcceptInvitationPage } from '@/pages/invitations/accept-invitation';
import { NotFoundPage } from '@/pages/not-found';
import { ChannelView } from '@/pages/channels/channel-view';
import { DmView } from '@/pages/messages/dm-view';
import { GroupView } from '@/pages/groups/group-view';
import { MeetingsPage } from '@/pages/meetings/meetings-page';
import { AcceptInvitePage } from '@/pages/auth/accept-invite';
import { AdminDashboard } from '@/pages/admin/admin-dashboard';
import { AccessDeniedPage } from '@/pages/access-denied';
import { SuperAdminGuard } from '@/routes/super-admin-guard';
import { SuperAdminLayout } from '@/layouts/super-admin-layout';
import { SuperAdminDashboard } from '@/pages/super-admin/super-admin-dashboard';
import { RouteErrorFallback } from '@/components/layout/route-error-boundary';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/login" replace />,
    errorElement: <RouteErrorFallback />,
  },
  {
    element: <AuthLayout />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        path: '/login',
        element: <LoginPage />,
      },
      {
        path: '/register',
        element: <RegisterPage />,
      },
      {
        path: '/forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: '/reset-password',
        element: <ResetPasswordPage />,
      },
    ],
  },
  {
    path: '/verify-email',
    element: <VerifyEmailPage />,
  },
  {
    path: '/invite/:token',
    element: <AcceptInvitationPage />,
  },
  {
    path: '/accept-invite',
    element: <AcceptInvitePage />,
  },
  {
    path: '/onboarding',
    element: <AuthGuard />,
    children: [
      {
        index: true,
        element: <ModeSelectPage />,
      },
    ],
  },
  {
    path: '/personal',
    element: <AuthGuard />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        path: '',
        element: <PersonalShell />,
        errorElement: <RouteErrorFallback />,
        children: [
          {
            index: true,
            element: <PersonalPlaceholder />,
            errorElement: <RouteErrorFallback />,
          },
          {
            path: ':chatId',
            element: <PersonalChatView />,
            errorElement: <RouteErrorFallback />,
          },
        ],
      },
    ],
  },
  {
    path: '/w/:workspaceId',
    element: <AuthGuard />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        element: <AppLayout />,
        errorElement: <RouteErrorFallback />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: 'channels/:channelId',
            element: <ChannelView />,
          },
          {
            path: 'messages/:conversationId',
            element: <DmView />,
          },
          {
            path: 'groups/:groupId',
            element: <GroupView />,
          },
          {
            path: 'meetings',
            element: <MeetingsPage />,
          },
          {
            path: 'settings/profile',
            element: <ProfileSettingsPage />,
          },
          {
            path: 'settings/organization',
            element: <OrganizationSettingsPage />,
          },
          {
            path: 'settings/workspace',
            element: <WorkspaceSettingsPage />,
          },
          {
            path: 'settings/departments',
            element: <DepartmentsPage />,
          },
        ],
      },
    ],
  },
  {
    path: '/admin',
    element: <AuthGuard />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          {
            index: true,
            element: <AdminDashboard defaultTab="overview" />,
          },
          {
            path: 'users',
            element: <AdminDashboard defaultTab="members" />,
          },
          {
            path: 'members',
            element: <AdminDashboard defaultTab="members" />,
          },
          {
            path: 'organizations',
            element: <OrganizationSettingsPage />,
          },
          {
            path: 'workspaces',
            element: <AdminDashboard defaultTab="workspaces" />,
          },
          {
            path: 'billing',
            element: <AdminDashboard defaultTab="billing" />,
          },
          {
            path: 'settings',
            element: <OrganizationSettingsPage />,
          },
          {
            path: 'audit-logs',
            element: <AdminDashboard defaultTab="audit" />,
          },
        ],
      },
    ],
  },
  {
    path: '/403',
    element: <AccessDeniedPage />,
  },
  {
    path: '/super-admin',
    element: <SuperAdminGuard />,
    children: [
      {
        element: <SuperAdminLayout />,
        children: [
          {
            index: true,
            element: <SuperAdminDashboard initialTab="overview" />,
          },
          {
            path: 'organizations',
            element: <SuperAdminDashboard initialTab="organizations" />,
          },
          {
            path: 'users',
            element: <SuperAdminDashboard initialTab="users" />,
          },
          {
            path: 'billing',
            element: <SuperAdminDashboard initialTab="billing" />,
          },
          {
            path: 'audit-logs',
            element: <SuperAdminDashboard initialTab="overview" />,
          },
          {
            path: 'settings',
            element: <SuperAdminDashboard initialTab="settings" />,
          },
          {
            path: 'reports',
            element: <SuperAdminDashboard initialTab="overview" />,
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
]);
