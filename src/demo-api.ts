export async function requestDemo(path: string, options?: RequestInit): Promise<Response> {
  if (import.meta.env.MODE === 'pages') {
    const { request } = await import('./pages-api')
    return request(path, options)
  }
  return fetch(path, options)
}
