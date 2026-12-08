/** Startup probe of the web APIs packages/core relies on (Hermes + polyfills). Logged once at startup. */
export type SelfCheck = Record<string, string>;

function probe(fn: () => string): string {
  try {
    return fn();
  } catch (e) {
    return `FAIL ${e instanceof Error ? e.message : String(e)}`;
  }
}

let last: SelfCheck | null = null;

export function runSelfCheck(): SelfCheck {
  const result: SelfCheck = {
    getRandomValues: probe(() => {
      const a = crypto.getRandomValues(new Uint8Array(8));
      return `ok ${Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    }),
    btoa: probe(() => {
      const s = btoa('lid:ok');
      return atob(s) === 'lid:ok' ? `ok ${s}` : 'FAIL roundtrip';
    }),
    TextEncoder: probe(() => {
      const bytes = new TextEncoder().encode('Grüße');
      const back = typeof TextDecoder === 'function' ? new TextDecoder().decode(bytes) : '(no TextDecoder)';
      return `ok ${bytes.length} bytes, decode=${back}`;
    }),
    AbortController: probe(() => {
      const c = new AbortController();
      c.abort();
      return c.signal.aborted ? 'ok' : 'FAIL not aborted';
    }),
    intlBerlin: probe(() => {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Berlin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const parts = fmt.formatToParts(Date.now());
      return `ok ${parts.map((p) => `${p.type}=${p.value}`).join(',')}`;
    }),
  };
  console.log('[lid] self-check', JSON.stringify(result));
  return (last = result);
}

export const lastSelfCheck = () => last;
