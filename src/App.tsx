import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { LocationProvider } from './context/LocationContext';
import { MediaViewerProvider } from './context/MediaViewerContext';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLoginPage } from './pages/auth/AdminLoginPage';
import { AuthCallbackPage } from './pages/auth/AuthCallbackPage';
import { CompleteProfilePage } from './pages/auth/CompleteProfilePage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage';
import { AboutPage } from './pages/marketplace/AboutPage';
import { BrowseStoresPage } from './pages/marketplace/BrowseStoresPage';
import { CheckoutPage } from './pages/marketplace/CheckoutPage';
import { HomePage } from './pages/marketplace/HomePage';
import { StorefrontPage } from './pages/marketplace/StorefrontPage';
import { SellerDashboardPage } from './pages/seller/SellerDashboardPage';

export default function App() {
  return (
    <AuthProvider>
      <LocationProvider>
        <CartProvider>
          <BrowserRouter>
            <MediaViewerProvider>
              <Routes>
              {/* Public Marketplace */}
              <Route path="/" element={<HomePage />} />
              <Route path="/browse" element={<BrowseStoresPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/store/:slug" element={<StorefrontPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />

              {/* Auth */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route path="/complete-profile" element={<CompleteProfilePage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />

              {/* Role Protected Dashboards */}
              <Route
                path="/customer"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CustomerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/seller"
                element={
                  <ProtectedRoute allowedRoles={['seller']}>
                    <SellerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </MediaViewerProvider>
          </BrowserRouter>
        </CartProvider>
      </LocationProvider>
    </AuthProvider>
  );
}
