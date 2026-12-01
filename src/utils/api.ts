export async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const signal = options.signal ?? AbortSignal.timeout(12000);
  try {
    const response = await fetch(url, { ...options, signal });
    const data = response.headers.get('content-type')?.includes('application/json')
      ? await response.json().catch(() => null)
      : null;
    if (!response.ok || data === null) {
      throw new Error(typeof data?.error === 'string' ? data.error : 'The server did not return the expected response. Try again.');
    }
    return data as T;
  } catch (error) {
    if (signal.aborted) throw new Error('The request timed out. Try again.');
    if (error instanceof TypeError) throw new Error('Could not connect to the server. Check your connection and try again.');
    throw error;
  }
}
