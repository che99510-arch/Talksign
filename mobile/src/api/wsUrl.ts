export function socketUrl(baseUrl: string, path: string): string {
  const origin = baseUrl.replace(/\/+$/, '').replace(/^http/, 'ws');
  return `${origin}${path}`;
}
