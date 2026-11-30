import { BlobNotFoundError, head, issueSignedToken, presignUrl } from '@vercel/blob';
import { MAX_FILE_SIZE } from '@certtrack/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BlobStorage } from './blob-storage.js';

vi.mock('@vercel/blob', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vercel/blob')>()),
  issueSignedToken: vi.fn(),
  presignUrl: vi.fn(),
  head: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(issueSignedToken).mockResolvedValue({
    delegationToken: 'delegation',
    clientSigningToken: 'signing',
    validUntil: Date.now() + 60_000,
  });
  vi.mocked(presignUrl).mockResolvedValue({ presignedUrl: 'https://blob.example/upload' });
});

describe('BlobStorage', () => {
  it('signs an upload URL for one file of one type, up to 10 MB, without overwrites', async () => {
    const url = await new BlobStorage().uploadUrl('abc.pdf', 'application/pdf');

    expect(url).toBe('https://blob.example/upload');
    const limits = { allowedContentTypes: ['application/pdf'], maximumSizeInBytes: MAX_FILE_SIZE };
    expect(issueSignedToken).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: 'evidence/abc.pdf', operations: ['put'], ...limits }),
    );
    expect(presignUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        pathname: 'evidence/abc.pdf',
        access: 'private',
        allowOverwrite: false,
        addRandomSuffix: false,
        ...limits,
      }),
    );
  });

  it('reports a key with nothing behind it as not uploaded', async () => {
    vi.mocked(head).mockRejectedValue(new BlobNotFoundError());
    expect(await new BlobStorage().stat('abc.pdf')).toBeNull();
  });

  it('returns what Blob actually stored', async () => {
    vi.mocked(head).mockResolvedValue({ size: 42, contentType: 'application/pdf' } as Awaited<
      ReturnType<typeof head>
    >);
    expect(await new BlobStorage().stat('abc.pdf')).toEqual({
      size: 42,
      contentType: 'application/pdf',
    });
  });
});
