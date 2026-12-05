import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import { QueryProvider } from '@/providers/query-provider';
import { AuthProvider } from '@/providers/auth-provider';
import { GlobalErrorBoundary } from '@/components/layout/global-error-boundary';
import { IncomingCallListener } from '@/components/chat/incoming-call-listener';
import { router } from '@/routes';

export function App() {
  return (
    <GlobalErrorBoundary>
      <QueryProvider>
        <AuthProvider>
          <RouterProvider router={router} />
          <IncomingCallListener />
          <Toaster position="top-right" richColors />
        </AuthProvider>
      </QueryProvider>
    </GlobalErrorBoundary>
  );
}

export default App;
