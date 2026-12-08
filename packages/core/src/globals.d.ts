/**
 * The web-standard APIs core may use: available in browsers and in React Native (Hermes). Declared
 * here instead of lib "DOM" so that window, document, navigator, localStorage and location fail to
 * type-check in core. The web and mobile apps compile core with their own, fuller typings.
 */
declare function setTimeout(cb: () => void, ms?: number): number;
declare function clearTimeout(id: number | undefined): void;
declare function setInterval(cb: () => void, ms?: number): number;
declare function clearInterval(id: number | undefined): void;
declare function btoa(s: string): string;
declare function atob(s: string): string;

declare const crypto: { getRandomValues<T extends Uint8Array>(a: T): T };
declare const console: { log(...a: unknown[]): void; warn(...a: unknown[]): void; error(...a: unknown[]): void };

interface AbortSignal {
  readonly aborted: boolean;
}
declare class AbortController {
  readonly signal: AbortSignal;
  abort(): void;
}

type HeadersInit = Record<string, string> | Headers;
declare class Headers {
  constructor(init?: HeadersInit);
  get(name: string): string | null;
  set(name: string, value: string): void;
}
interface RequestInit {
  method?: string;
  headers?: HeadersInit;
  body?: string;
  signal?: AbortSignal;
}
interface Response {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}
declare function fetch(url: string, init?: RequestInit): Promise<Response>;

interface MessageEvent {
  readonly data: unknown;
}
interface CloseEvent {
  readonly code: number;
}
declare class WebSocket {
  static readonly OPEN: number;
  constructor(url: string);
  readonly readyState: number;
  onopen: (() => void) | null;
  onmessage: ((e: MessageEvent) => void) | null;
  onclose: ((e: CloseEvent) => void) | null;
  send(data: string): void;
  close(): void;
}

// Only for type-checking @lid/shared modules core imports; React Native's URL lacks most getters, so core itself must not use it.
declare class URL {
  constructor(url: string);
  readonly protocol: string;
  readonly hostname: string;
  readonly origin: string;
}
