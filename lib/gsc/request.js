// Report queries can take nearly a minute, especially keyword breakdowns.
// Retry only transient failures, with a shorter second attempt and no secrets in errors.
export async function gscJson(url, options, {timeouts = [65000, 20000], fetchImpl = fetch} = {}) {
  for (let attempt = 0; attempt < timeouts.length; attempt++) {
    try {
      const response = await fetchImpl(url, {...options, signal: AbortSignal.timeout(timeouts[attempt])});
      if (!response.ok) {
        const error = new Error('GSC query failed');
        error.status = response.status;
        throw error;
      }
      return await response.json();
    } catch (error) {
      const retryable = error.name === 'TimeoutError' || error instanceof TypeError ||
        error.status === 429 || error.status >= 500;
      if (!retryable || attempt === timeouts.length - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
}
