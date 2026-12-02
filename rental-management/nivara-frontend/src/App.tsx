import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LenisProvider } from './context/LenisContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

// Pages
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import PropertiesPage from './pages/properties/PropertiesPage';
import PropertyDetailPage from './pages/properties/PropertyDetailPage';
import UnitsPage from './pages/properties/UnitsPage';
import ApplicationsPage from './pages/applications/ApplicationsPage';
import BrowseUnitsPage from './pages/units/BrowseUnitsPage';
import LeasesPage from './pages/leases/LeasesPage';
import BillingLandingPage from './pages/billing/BillingLandingPage';
import BillingPage from './pages/billing/BillingPage';
import MaintenancePage from './pages/maintenance/MaintenancePage';
import ReportsPage from './pages/reports/ReportsPage';
import LandingPage from './pages/LandingPage';
import ProfilePage from './pages/profile/ProfilePage';
import VerifyEmailPage from './pages/auth/VerifyEmailPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';
import AcceptInvitePage from './pages/auth/AcceptInvitePage';
import TermsOfServicePage from './pages/legal/TermsOfServicePage';
import PrivacyPolicyPage from './pages/legal/PrivacyPolicyPage';

export default function App() {
  return (
    <ThemeProvider>
      <LenisProvider>
        <AuthProvider>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/terms" element={<TermsOfServicePage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />

        {/* Protected app shell */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* Properties — OWNER and MANAGER only */}
            <Route element={<ProtectedRoute allowedRoles={['OWNER', 'MANAGER']} />}>
              <Route path="/properties" element={<PropertiesPage />} />
              <Route path="/properties/:id" element={<PropertyDetailPage />} />
              <Route path="/properties/:propertyId/units" element={<UnitsPage />} />
            </Route>

            {/* Browse Units — TENANT only */}
            <Route element={<ProtectedRoute allowedRoles={['TENANT']} />}>
              <Route path="/browse-units" element={<BrowseUnitsPage />} />
            </Route>

            {/* Applications — all roles except MAINTENANCE_STAFF */}
            <Route
              element={<ProtectedRoute allowedRoles={['OWNER', 'MANAGER', 'TENANT']} />}
            >
              <Route path="/applications" element={<ApplicationsPage />} />
            </Route>

            {/* Leases — OWNER, MANAGER, TENANT */}
            <Route
              element={<ProtectedRoute allowedRoles={['OWNER', 'MANAGER', 'TENANT']} />}
            >
              <Route path="/leases" element={<LeasesPage />} />
            </Route>

            {/* Billing — OWNER, MANAGER, TENANT */}
            <Route
              element={<ProtectedRoute allowedRoles={['OWNER', 'MANAGER', 'TENANT']} />}
            >
              <Route path="/billing" element={<BillingLandingPage />} />
              <Route path="/billing/:leaseId" element={<BillingPage />} />
            </Route>

            {/* Maintenance — all roles */}
            <Route path="/maintenance" element={<MaintenancePage />} />

            {/* Reports — all roles (role-aware views) */}
            <Route element={<ProtectedRoute allowedRoles={['OWNER', 'MANAGER', 'TENANT', 'MAINTENANCE_STAFF']} />}>
              <Route path="/reports" element={<ReportsPage />} />
            </Route>
          </Route>
        </Route>

        {/* Public home */}
        <Route path="/" element={<LandingPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
        </AuthProvider>
      </LenisProvider>
    </ThemeProvider>
  );
}
