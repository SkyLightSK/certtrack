import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { server } from '../../test/server';
import { ReviewForm } from './ReviewForm';

const detail = { id: 'r1', status: 'APPROVED', submissions: [] };

describe('ReviewForm', () => {
  it('asks for a comment before requesting changes', async () => {
    let called = false;
    server.use(
      http.post('*/api/submissions/s1/review', () => {
        called = true;
        return HttpResponse.json(detail);
      }),
    );
    renderWithProviders(<ReviewForm submissionId="s1" />);

    await userEvent.click(screen.getByRole('button', { name: 'Request changes' }));

    expect(screen.getByText('Explain what needs to change')).toBeInTheDocument();
    expect(called).toBe(false);
  });

  it('sends the decision with the comment', async () => {
    let body: unknown;
    server.use(
      http.post('*/api/submissions/s1/review', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(detail);
      }),
    );
    renderWithProviders(<ReviewForm submissionId="s1" />);

    await userEvent.type(screen.getByLabelText(/Comment/), 'March is missing');
    await userEvent.click(screen.getByRole('button', { name: 'Request changes' }));

    await expect
      .poll(() => body)
      .toEqual({
        decision: 'REQUEST_CHANGES',
        comment: 'March is missing',
      });
  });

  it('approves without a comment', async () => {
    let body: unknown;
    server.use(
      http.post('*/api/submissions/s1/review', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(detail);
      }),
    );
    renderWithProviders(<ReviewForm submissionId="s1" />);

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));

    await expect.poll(() => body).toEqual({ decision: 'APPROVE', comment: '' });
  });
});
