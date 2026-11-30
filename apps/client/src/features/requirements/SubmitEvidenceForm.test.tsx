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

/** The API hands out one upload URL per file, and the uploads succeed. */
function uploadsWork() {
  const uploaded: Record<string, string> = {};
  server.use(
    http.post('*/api/uploads', async ({ request }) => {
      const { files } = (await request.json()) as { files: { name: string }[] };
      return HttpResponse.json(
        files.map((_, i) => ({ key: `key-${i}.pdf`, url: `/api/uploads/key-${i}.pdf` })),
      );
    }),
    http.put('*/api/uploads/:key', async ({ params, request }) => {
      uploaded[params.key as string] = await request.text();
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return uploaded;
}

describe('SubmitEvidenceForm', () => {
  it('uploads the files first, then submits the note with their keys', async () => {
    const uploaded = uploadsWork();
    let submitted: unknown;
    server.use(
      http.post('*/api/requirements/r1/submissions', async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json({ id: 'r1', submissions: [] }, { status: 201 });
      }),
    );
    renderWithProviders(<SubmitEvidenceForm requirementId="r1" />);

    await userEvent.type(screen.getByLabelText('What does this evidence show?'), 'Bills for 2026');
    await userEvent.upload(screen.getByLabelText('Files'), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    await expect
      .poll(() => submitted)
      .toEqual({
        note: 'Bills for 2026',
        files: [{ key: 'key-0.pdf', name: 'report.pdf' }],
      });
    expect(uploaded).toEqual({ 'key-0.pdf': 'x'.repeat(100) });
  });

  it("doesn't submit when an upload fails", async () => {
    uploadsWork();
    let submitted = false;
    server.use(
      http.put('*/api/uploads/:key', () => new HttpResponse(null, { status: 500 })),
      http.post('*/api/requirements/r1/submissions', () => {
        submitted = true;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    renderWithProviders(<SubmitEvidenceForm requirementId="r1" />);

    await userEvent.type(screen.getByLabelText('What does this evidence show?'), 'Bills');
    await userEvent.upload(screen.getByLabelText('Files'), pdf());
    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("report.pdf couldn't be uploaded");
    expect(submitted).toBe(false);
  });

  it("doesn't upload without a note or a file", async () => {
    renderWithProviders(<SubmitEvidenceForm requirementId="r1" />);

    await userEvent.click(screen.getByRole('button', { name: 'Submit for review' }));

    expect(await screen.findByText('Describe what the evidence shows')).toBeInTheDocument();
  });

  it('shows the API error, e.g. when someone else submitted first', async () => {
    uploadsWork();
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
