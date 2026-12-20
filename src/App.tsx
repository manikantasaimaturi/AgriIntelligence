import { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth.tsx';
import { I18nProvider } from './lib/i18n.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { FarmerDashboard } from './pages/FarmerDashboard.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { OfficialDashboard } from './pages/OfficialDashboard.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { TraderDashboard } from './pages/TraderDashboard.tsx';
import { UserRole } from './types.ts';

function RoleRoute({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/farmer" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            {/* Farmer Intelligence is browsable publicly with sample data and unlocks favorites/alerts when signed in */}
            <Route path="/farmer" element={<FarmerDashboard />} />
            <Route
              path="/official"
              element={
                <RoleRoute roles={['official']}>
                  <OfficialDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/trader"
              element={
                <RoleRoute roles={['trader']}>
                  <TraderDashboard />
                </RoleRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <RoleRoute roles={['admin']}>
                  <AdminDashboard />
                </RoleRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
