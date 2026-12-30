import React, { useEffect, useState, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DownloadProvider } from './context/DownloadContext';
import { UploadProvider } from './context/UploadContext';
import { TimeSyncProvider } from './context/TimeSyncContext';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

import Header from './components/Header';
import BottomNav from './components/BottomNav';

import Home from './pages/Home';
import Movies from './pages/Movies';
import Adult from './pages/Adult';
import Profile from './pages/Profile';
import Saved from './pages/Saved';
import MovieDetails from './pages/MovieDetails';
import Watch from './pages/Watch';
import Downloads from './pages/Downloads';
import Login from './pages/Login';
import Signup from './pages/Signup';
import ChannelDetails from './pages/ChannelDetails';
import PornstarDetails from './pages/PornstarDetails';
import CategoryDetails from './pages/CategoryDetails';
import Notifications from './pages/Notifications';
import AdminUploadHub from './pages/AdminUploadHub';
import UploadCenter from './pages/UploadCenter';
import EditMedia from './pages/EditMedia';

// Primary tab routes that persist in memory without refreshing/reloading
const MAIN_TAB_PATHS = ['/', '/movies', '/18+', '/profile'];

// Protected Route Guard with Offline Access Control
const ProtectedRoute = ({ children, allowedOffline = false }) => {
  const { user } = useAuth();
  const isOnline = navigator.onLine;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isOnline && !allowedOffline) {
    return <Navigate to="/downloads" replace />;
  }

  return children;
};

// Global Android Hardware Back Button & Network Navigation Handler
const GlobalAppListeners = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const backListener = CapacitorApp.addListener('backButton', async () => {
      const isOnline = navigator.onLine;
      const path = location.pathname;

      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch (e) {
          console.warn('Error exiting fullscreen:', e);
        }
        return;
      }

      if (path === '/login' || path === '/signup') {
        CapacitorApp.minimizeApp();
        return;
      }

      if (isOnline && path === '/') {
        CapacitorApp.minimizeApp();
        return;
      }
      if (!isOnline && path === '/downloads') {
        CapacitorApp.minimizeApp();
        return;
      }

      const secondaryTabs = ['/movies', '/18+', '/profile', '/notifications', '/admin/upload', '/admin/center', '/admin/edit'];
      if (isOnline && secondaryTabs.includes(path)) {
        navigate('/', { replace: true });
        return;
      }

      if (!isOnline) {
        if (location.pathname.startsWith('/watch')) {
          navigate('/downloads', { replace: true });
          return;
        }
      }

      if (window.history.length > 2) {
        navigate(-1);
      } else {
        navigate(isOnline ? '/' : '/downloads', { replace: true });
      }
    });

    return () => {
      backListener.then((listener) => listener.remove());
    };
  }, [location, navigate]);

  useEffect(() => {
    const handleOffline = () => {
      const allowedOfflinePaths = ['/downloads'];
      const isWatchPage = location.pathname.startsWith('/watch');

      if (!allowedOfflinePaths.includes(location.pathname) && !isWatchPage) {
        navigate('/downloads', { replace: true });
      }
    };

    const handleOnline = () => {
      if (location.pathname !== '/login' && location.pathname !== '/signup') {
        navigate('/', { replace: true });
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    if (!navigator.onLine) {
      handleOffline();
    }

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [navigate, location]);

  return null;
};

// Persistent Tabs Component (Keeps all primary tabs loaded in memory with zero refetch & scroll preservation)
const PersistentTabs = ({ isOnline }) => {
  const { user, is18Plus } = useAuth();
  const location = useLocation();

  const scrollPositions = useRef({
    '/': 0,
    '/movies': 0,
    '/18+': 0,
    '/profile': 0,
  });
  const prevPathRef = useRef(location.pathname);

  // Preserve and restore scroll positions across tab changes
  useEffect(() => {
    const prev = prevPathRef.current;
    const current = location.pathname;

    if (MAIN_TAB_PATHS.includes(prev)) {
      scrollPositions.current[prev] = window.scrollY;
    }

    if (MAIN_TAB_PATHS.includes(current)) {
      const targetY = scrollPositions.current[current] || 0;
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'instant' });
      });
    }

    prevPathRef.current = current;
  }, [location.pathname]);

  if (!user) return null;

  const isCurrentTab = (path) => location.pathname === path;

  return (
    <div className="w-full">
      <div style={{ display: isOnline && isCurrentTab('/') ? 'block' : 'none' }}>
        <Home />
      </div>

      <div style={{ display: isOnline && isCurrentTab('/movies') ? 'block' : 'none' }}>
        <Movies />
      </div>

      {is18Plus && (
        <div style={{ display: isOnline && isCurrentTab('/18+') ? 'block' : 'none' }}>
          <Adult />
        </div>
      )}

      <div style={{ display: isCurrentTab('/profile') ? 'block' : 'none' }}>
        <Profile />
      </div>
    </div>
  );
};

// Layout Wrapper with Persistent Tabs & Offline Navigation Restriction
const Layout = ({ children }) => {
  const { user } = useAuth();
  const location = useLocation();
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
    };
  }, []);

  const isWatchPage = location.pathname.startsWith('/watch');
  const shouldHideBottomNav = !isOnline || (user && !isWatchPage);
  const isMainTab = !!user && MAIN_TAB_PATHS.includes(location.pathname);

  return (
    <div className="min-h-screen bg-black text-white max-w-md mx-auto relative flex flex-col">
      <GlobalAppListeners />
      {user && !isWatchPage && <Header />}
      <main className="flex-1 w-full">
        {user && <PersistentTabs isOnline={isOnline} />}
        <div style={{ display: isMainTab ? 'none' : 'block' }}>
          {children}
        </div>
      </main>
      {shouldHideBottomNav && !isWatchPage && <BottomNav />}
    </div>
  );
};

// App Routes (Matches secondary & detail routes without unmounting primary tabs)
const AppRoutes = () => {
  const { user, is18Plus } = useAuth();

  return (
    <Routes>
      {/* Primary Tab Routes - handled by PersistentTabs when authenticated */}
      <Route path="/" element={!user ? <Navigate to="/login" replace /> : null} />
      <Route path="/movies" element={!user ? <Navigate to="/login" replace /> : null} />
      <Route
        path="/18+"
        element={
          !user ? (
            <Navigate to="/login" replace />
          ) : !is18Plus ? (
            <Navigate to="/profile" replace />
          ) : null
        }
      />
      <Route path="/profile" element={!user ? <Navigate to="/login" replace /> : null} />

      {/* Public Auth Routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />

      {/* Online-Only Protected Secondary Routes */}
      <Route
        path="/saved"
        element={
          <ProtectedRoute allowedOffline={false}>
            <Saved />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute allowedOffline={false}>
            <Notifications />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/upload"
        element={
          <ProtectedRoute allowedOffline={false}>
            <AdminUploadHub />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/center"
        element={
          <ProtectedRoute allowedOffline={false}>
            <UploadCenter />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/edit"
        element={
          <ProtectedRoute allowedOffline={false}>
            <EditMedia />
          </ProtectedRoute>
        }
      />
      <Route
        path="/movie/:id"
        element={
          <ProtectedRoute allowedOffline={false}>
            <MovieDetails />
          </ProtectedRoute>
        }
      />
      <Route
        path="/channel/:id"
        element={
          <ProtectedRoute allowedOffline={false}>
            <ChannelDetails />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pornstar/:id"
        element={
          <ProtectedRoute allowedOffline={false}>
            <PornstarDetails />
          </ProtectedRoute>
        }
      />
      <Route
        path="/category/:id"
        element={
          <ProtectedRoute allowedOffline={false}>
            <CategoryDetails />
          </ProtectedRoute>
        }
      />

      {/* Offline-Allowed Protected Routes */}
      <Route
        path="/downloads"
        element={
          <ProtectedRoute allowedOffline={true}>
            <Downloads />
          </ProtectedRoute>
        }
      />
      <Route
        path="/watch/:id"
        element={
          <ProtectedRoute allowedOffline={true}>
            <Watch />
          </ProtectedRoute>
        }
      />

      {/* Catch-All Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <DownloadProvider>
          <UploadProvider>
            <TimeSyncProvider>
              <Layout>
                <AppRoutes />
              </Layout>
            </TimeSyncProvider>
          </UploadProvider>
        </DownloadProvider>
      </AuthProvider>
    </Router>
  );
}