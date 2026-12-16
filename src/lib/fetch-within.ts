export const fetchWithin =
  (ms: number): typeof fetch =>
  (input, init) => {
    const limit = new AbortController();
    setTimeout(() => limit.abort(), ms);
    return fetch(input, { ...init, signal: limit.signal });
  };
