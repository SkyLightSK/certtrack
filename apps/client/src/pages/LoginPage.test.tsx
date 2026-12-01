import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { server } from '../test/server';
import { renderRoutes } from '../test/render';
import { LoginPage } from './LoginPage';

const user = { id: 'u1', name: 'Olena', email: 'member@certtrack.dev', role: 'MEMBER' };

function renderLogin(path = '/login') {
  return renderRoutes(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/requirements/:id', element: <p>Requirement page</p> },
      { path: '/', element: <p>Dashboard</p> },
    ],
    path,
  );
}

describe('LoginPage', () => {
  it('checks the fields before calling the API', async () => {
    server.use(
      http.get('*/api/auth/session', () => HttpResponse.json({ user: null, demo: false })),
    );
    renderLogin();

    await userEvent.type(await screen.findByLabelText('Email'), 'not-an-email');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
  });

  it('shows the error from the API', async () => {
    server.use(
      http.get('*/api/auth/session', () => HttpResponse.json({ user: null, demo: false })),
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ error: 'Wrong email or password' }, { status: 401 }),
      ),
    );
    renderLogin();

    await userEvent.type(await screen.findByLabelText('Email'), 'member@certtrack.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password');
  });

  it('goes back to the page that asked for a login', async () => {
    server.use(
      http.get('*/api/auth/session', () => HttpResponse.json({ user: null, demo: false })),
      http.post('*/api/auth/login', () => HttpResponse.json(user)),
    );
    const { router } = renderLogin('/login?next=%2Frequirements%2Fabc');

    await userEvent.click(await screen.findByRole('button', { name: 'member@certtrack.dev' }));
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Requirement page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/requirements/abc');
  });

  it('ignores a "next" that points to another site', async () => {
    server.use(http.get('*/api/auth/session', () => HttpResponse.json({ user, demo: false })));
    renderLogin('/login?next=//evil.example.com');

    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });
});
