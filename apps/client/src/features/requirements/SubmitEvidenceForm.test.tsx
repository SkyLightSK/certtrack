import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { server } from '../../test/server';
import { checkFiles, SubmitEvidenceForm } from './SubmitEvidenceForm';

const pdf = (name = 'report.pdf', size = 100) =>
  new File(['x'.repeat(size)], name, { type: 'application/pdf' });

describe('checkFiles', () => {
  it('accepts allowed files', () => {
    expect(checkFiles([pdf()])).toBeNull();
  });

  it('needs at least one and at most five files', () => {
    expect(checkFiles([])).toBe('Attach at least one file');
    expect(checkFiles(Array.from({ length: 6 }, (_, i) => pdf(`${i}.pdf`)))).toBe(
      'Attach at most 5 files',
    );
  });

  it('rejects other types and big files', () => {
    const html = new File(['<p>'], 'page.html', { type: 'text/html' });
    expect(checkFiles([html])).toBe("page.html: this file type isn't accepted");
    expect(checkFiles([pdf('huge.pdf', 11 * 1024 * 1024)])).toBe('huge.pdf is larger than 10.0 MB');
  });
});

describe('SubmitEvidenceForm', () => {
  it('sends the note and the files as a multipart form', async () => {
    let sent: FormData | undefined;
    server.use(
      http.post('*/api/requirements/r1/submissions', async ({ request }) => {
        sent = await request.formData();
        return HttpResponse.json({ id: 'r1', submissions: [] }, { status: 201 });
      }),
    );
    renderWithProviders(<SubmitEvidenceForm requirementId="r1" />);

    await userEvent.type(screen.getByLabelText('What does this evidence show?'), 'Bills for 2026');
    await userEvent.upload(screen.getByLabelText('Files'), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    await screen.findByRole('button', { name: 'Submit for review' });
    await expect.poll(() => sent?.get('note')).toBe('Bills for 2026');
    // jsdom's FormData loses the file name on its way through Node's fetch (a real
    // browser keeps it), so the test checks the content instead.
    const file = sent?.get('files') as File;
    expect(await file.text()).toBe('x'.repeat(100));
  });

  it("doesn't upload without a note or a file", async () => {
    renderWithProviders(<SubmitEvidenceForm requirementId="r1" />);

    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    expect(await screen.findByText('Describe what the evidence shows')).toBeInTheDocument();
  });

  it('shows the API error, e.g. when someone else submitted first', async () => {
    server.use(
      http.post('*/api/requirements/r1/submissions', () =>
        HttpResponse.json(
          { error: 'This requirement is already in review or approved' },
          { status: 409 },
        ),
      ),
    );
    renderWithProviders(<SubmitEvidenceForm requirementId="r1" />);

    await userEvent.type(screen.getByLabelText('What does this evidence show?'), 'Bills');
    await userEvent.upload(screen.getByLabelText('Files'), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already in review');
  });
});
