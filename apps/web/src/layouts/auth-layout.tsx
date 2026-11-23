import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { MessageSquare, ShieldCheck, Zap, Users } from 'lucide-react';

export function AuthLayout() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      {/* Left panel - Hero / Brand (visible on md+) */}
      <div className="hidden md:flex md:w-1/2 bg-gradient-to-br from-blue-600 via-indigo-600 to-indigo-800 text-white flex-col justify-between p-12 relative overflow-hidden">
        {/* Background decorative circles */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-blue-400/20 rounded-full blur-3xl pointer-events-none" />

        {/* Top: Logo */}
        <div className="relative z-10">
          <Link to="/" className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <div className="h-10 w-10 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center border border-white/30 shadow-inner">
              <MessageSquare className="h-6 w-6 text-white" />
            </div>
            <span>ITConnect</span>
          </Link>
          <p className="mt-2 text-sm text-blue-100 font-medium">
            Enterprise Communication Platform
          </p>
        </div>

        {/* Middle: Value propositions */}
        <div className="relative z-10 my-auto space-y-6 max-w-md">
          <h1 className="text-3xl font-extrabold leading-tight">
            One unified workspace for Slack, Teams & WhatsApp workflows.
          </h1>
          <p className="text-blue-100 text-sm leading-relaxed">
            Fast, secure, enterprise-grade real-time chat, HD video meetings, team channels, and organization management.
          </p>

          <div className="space-y-4 pt-4 border-t border-white/20">
            <div className="flex items-start gap-3">
              <div className="p-1 rounded bg-white/20">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold">End-to-End Enterprise Security</h4>
                <p className="text-xs text-blue-100">Granular RBAC, audit logging, and encrypted sessions.</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-1 rounded bg-white/20">
                <Zap className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold">Real-Time Messaging & Presence</h4>
                <p className="text-xs text-blue-100">Zero-latency communication with multi-device sync.</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-1 rounded bg-white/20">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-sm font-semibold">Multi-Tenant Workspaces</h4>
                <p className="text-xs text-blue-100">Seamlessly navigate departments, teams, and client channels.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="relative z-10 text-xs text-blue-200">
          © {new Date().getFullYear()} ITConnect Inc. All rights reserved.
        </div>
      </div>

      {/* Right panel - Centered Form Outlet */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 md:p-12">
        {/* Mobile Header Logo */}
        <div className="md:hidden mb-8 flex items-center gap-2">
          <div className="h-9 w-9 rounded-lg bg-primary flex items-center justify-center text-primary-foreground">
            <MessageSquare className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold tracking-tight">ITConnect</span>
        </div>

        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
