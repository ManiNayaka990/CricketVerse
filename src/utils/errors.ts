/** Converts a database / network error into a safe, human-readable message. Raw SQL errors are never shown. */
export function toUserMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const err = e as { code?: string; message?: string } | null;
  if (!err) return fallback;
  const { code, message } = err;
  if (code === 'CV001' && message) return message;               // business-rule message raised by our own functions
  if (code === '42501' || code === 'PGRST301') return 'You do not have permission to do that.';
  if (code === '23505') return 'That record already exists.';
  if (code === '23503') return 'This record is referenced by other data (for example match history), so it cannot be deleted or changed this way.';
  if (code === '23514') return 'One of the values is outside the permitted range.';
  if (code === '23502') return 'A required value is missing.';
  if (code === '22P02') return 'One of the values has an invalid format.';
  if (message && /failed to fetch|networkerror|network request failed/i.test(message)) return 'Network error. Check your connection and try again.';
  return fallback;
}
