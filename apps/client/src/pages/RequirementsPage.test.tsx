import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { RequirementListItem } from '@certtrack/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoutes } from '../test/render';
import { server } from '../test/server';
import { RequirementsPage } from './RequirementsPage';

const section = { id: 's1', code: 'EN', title: 'Energy' };
const requirements: RequirementListItem[] = [
  {
    id: 'r1',
    code: 'EN-1',
    title: 'Energy baseline',
    section,
    status: 'APPROVED',
    updatedAt: null,
  },
  {
    id: 'r2',
    code: 'EN-2',
    title: 'Renewable electricity',
    section,
    status: 'IN_REVIEW',
    updatedAt: null,
  },
];

beforeEach(() => {
  server.use(
    // Filters on the fake server too, so the test sees what the real API would return.
    http.get('*/api/requirements', ({ request }) => {
      const status = new URL(request.url).searchParams.get('status');
      return HttpResponse.json(
        status ? requirements.filter((r) => r.status === status) : requirements,
      );
    }),
    http.get('*/api/progress', () =>
      HttpResponse.json({
        total: 2,
        byStatus: { NOT_STARTED: 0, IN_REVIEW: 1, CHANGES_REQUESTED: 0, APPROVED: 1 },
        sections: [{ ...section, total: 2, approved: 1 }],
      }),
    ),
  );
});

const rowNames = () =>
  within(screen.getByRole('table'))
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('RequirementsPage', () => {
  it('lists requirements with their status', async () => {
    renderRoutes([{ path: '/requirements', element: <RequirementsPage /> }], '/requirements');

    expect(await screen.findByText('Energy baseline')).toBeInTheDocument();
    expect(rowNames()).toEqual(['EN-1 Energy baseline', 'EN-2 Renewable electricity']);
    expect(screen.getByText('In review', { selector: 'span' })).toBeInTheDocument();
  });

  it('keeps the status filter in the URL', async () => {
    const { router } = renderRoutes(
      [{ path: '/requirements', element: <RequirementsPage /> }],
      '/requirements',
    );
    await screen.findByText('Energy baseline');

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'IN_REVIEW');

    await expect.poll(rowNames).toEqual(['EN-2 Renewable electricity']);
    expect(router.state.location.search).toBe('?status=IN_REVIEW');
  });

  it('reads the filter from the URL on load', async () => {
    renderRoutes(
      [{ path: '/requirements', element: <RequirementsPage /> }],
      '/requirements?status=APPROVED',
    );

    await expect
      .poll(() => screen.queryByRole('table') && rowNames())
      .toEqual(['EN-1 Energy baseline']);
    expect(screen.getByLabelText('Status')).toHaveValue('APPROVED');
  });

  it('says so when nothing matches', async () => {
    renderRoutes(
      [{ path: '/requirements', element: <RequirementsPage /> }],
      '/requirements?status=CHANGES_REQUESTED',
    );

    expect(await screen.findByText('No requirements match these filters.')).toBeInTheDocument();
  });
});
