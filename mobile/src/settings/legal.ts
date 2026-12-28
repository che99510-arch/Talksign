export type LegalPage = 'privacy' | 'delete-account';

export function legalPageUrl(baseUrl: string, page: LegalPage): string {
  return `${baseUrl.replace(/\/+$/, '')}/${page}/`;
}
