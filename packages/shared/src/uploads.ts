export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_FILES_PER_SUBMISSION = 5;

/** Documents and images people actually send as evidence: reports, invoices, photos. */
export const ALLOWED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'text/csv': 'CSV',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
};
