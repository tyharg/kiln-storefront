import { AsyncLocalStorage } from "node:async_hooks";
import type { IncomingMessage } from "node:http";

export const requests = new AsyncLocalStorage<IncomingMessage>();
const signals = new WeakMap<IncomingMessage, AbortSignal>();
export function attachSignal(req: IncomingMessage, signal: AbortSignal) {
  signals.set(req, signal);
}
export function requestSignal() {
  const req = requests.getStore();
  return req && signals.get(req);
}
export function request() {
  const r = requests.getStore();
  if (!r) throw Error("Use request() inside a Kiln request");
  return r;
}
export class Navigation extends Error {
  constructor(
    public status: number,
    public location?: string,
  ) {
    super("Navigation");
  }
}
export function notFound(): never {
  throw new Navigation(404);
}
export function redirect(path: string): never {
  if (!/^\/(?!\/)/.test(path) || /[\\\r\n]/.test(path))
    throw Error("Expected a local path");
  throw new Navigation(303, path);
}
