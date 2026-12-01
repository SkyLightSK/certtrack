import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { Layout } from '../../components/Layout';
import { renderRoutes } from '../../test/render';
import { server } from '../../test/server';
import { RequireAuth } from './guards';

const olena = { id: 'u1', name: 'Olena', email: 'member@certtrack.dev', role: 'MEMBER' };

function renderApp() {
  return renderRoutes(
    [
      { path: '/login', element: <h1>Log in</h1> },
      {
        element: (
          <RequireAuth>
            <Layout />
          </RequireAuth>
        ),
        children: [{ index: true, element: <p>Dashboard page</p> }],
      },
    ],
    '/',
  );
}

function demoSite() {
  const calls = { demoLogins: 0 };
  server.use(
    http.get('*/api/auth/session', () => HttpResponse.json({ user: null, demo: true })),
    http.post('*/api/auth/demo', () => {
      calls.demoLogins++;
      return HttpResponse.json(olena);
    }),
    http.post('*/api/auth/logout', () => new HttpResponse(null, { status: 204 })),
  );
  return calls;
}

describe('RequireAuth', () => {
  it('sends a visitor without a session to the login page', async () => {
    server.use(
      http.get('*/api/auth/session', () => HttpResponse.json({ user: null, demo: false })),
    );
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('logs a visitor to the public demo straight in', async () => {
    const calls = demoSite();
    renderApp();

    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(screen.getByText('Olena')).toBeInTheDocument();
    expect(calls.demoLogins).toBe(1);
  });

  it('leaves the demo on the login page after logging out, even after a reload', async () => {
    const calls = demoSite();
    renderApp();

    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();

    // A fresh query client is what a reload in the same tab looks like.
    cleanup();
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(calls.demoLogins).toBe(1);
  });
});
