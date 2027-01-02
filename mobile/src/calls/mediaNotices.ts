export function failureNotice(what: string, caught: unknown): string {
  const reason = caught instanceof Error ? caught.message : 'unknown error';
  return `${what} could not start: ${reason}. The call continues without it.`;
}
