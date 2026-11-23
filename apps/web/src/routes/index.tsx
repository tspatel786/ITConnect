import React from 'react';
import { createBrowserRouter, Navigate, useParams } from 'react-router-dom';

import { AuthLayout } from '@/layouts/auth-layout';
import { AppLayout } from '@/layouts/app-layout';
import { AdminLayout } from '@/layouts/admin-layout';
import { AuthGuard } from '@/routes/auth-guard';

import { LoginPage } from '@/pages/auth/login';
import { RegisterPage } from '@/pages/auth/register';
import { VerifyEmailPage } from '@/pages/auth/verify-email';
import { ForgotPasswordPage } from '@/pages/auth/forgot-password';
import { ResetPasswordPage } from '@/pages/auth/reset-password';
import { DashboardPage } from '@/pages/dashboard';
import { ProfileSettingsPage } from '@/pages/settings/profile';
import { NotFoundPage } from '@/pages/not-found';

function ChannelViewPlaceholder() {
  const { channelId } = useParams<{ channelId: string }>();
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
        #
      </div>
      <h2 className="text-xl font-bold tracking-tight">#{channelId || 'general'}</h2>
      <p className="text-sm text-muted-foreground mt-1 max-w-sm">
        Channel view coming soon. Live messaging and thread conversations will be rendered here.
      </p>
    </div>
  );
}

function MessagesViewPlaceholder() {
  const { conversationId } = useParams<{ conversationId: string }>();
  return (
    <div className="flex flex-col items-center justify-center h-full p-8 text-center">
      <div className="h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-3">
        @
      </div>
      <h2 className="text-xl font-bold tracking-tight">Conversation ({conversationId})</h2>
      <p className="text-sm text-muted-foreground mt-1 max-w-sm">
        Messages view coming soon. 1:1 and group direct chats will be rendered here.
      </p>
    </div>
  );
}

function AdminDashboardPlaceholder() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">
          System overview, metrics, subscription billing, and user management.
        </p>
      </div>
      <div className="rounded-lg border border-border bg-card p-8 text-center">
        <p className="text-muted-foreground text-sm">
          Admin Dashboard controls and analytics coming soon.
        </p>
      </div>
    </div>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/login" replace />,
  },
  {
    element: <AuthLayout />,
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
    path: '/w/:workspaceId',
    element: <AuthGuard />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: 'channels/:channelId',
            element: <ChannelViewPlaceholder />,
          },
          {
            path: 'messages/:conversationId',
            element: <MessagesViewPlaceholder />,
          },
          {
            path: 'settings/profile',
            element: <ProfileSettingsPage />,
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
            element: <AdminDashboardPlaceholder />,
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
