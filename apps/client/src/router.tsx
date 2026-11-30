import { createBrowserRouter, Link } from 'react-router';
import { Layout } from './components/Layout';
import { EmptyState } from './components/States';
import { RequireAuth, RequireRole } from './features/auth/guards';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { RequirementPage } from './pages/RequirementPage';
import { RequirementsPage } from './pages/RequirementsPage';
import { ReviewQueuePage } from './pages/ReviewQueuePage';
import { UsersPage } from './pages/UsersPage';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <Layout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'requirements', element: <RequirementsPage /> },
      { path: 'requirements/:id', element: <RequirementPage /> },
      {
        path: 'review',
        element: (
          <RequireRole roles={['REVIEWER', 'ADMIN']}>
            <ReviewQueuePage />
          </RequireRole>
        ),
      },
      {
        path: 'users',
        element: (
          <RequireRole roles={['ADMIN']}>
            <UsersPage />
          </RequireRole>
        ),
      },
      {
        path: '*',
        element: (
          <EmptyState>
            Page not found.{' '}
            <Link to="/" className="text-emerald-800 underline">
              Go to the dashboard
            </Link>
          </EmptyState>
        ),
      },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
