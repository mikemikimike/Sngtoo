import { api } from "../api";
import type { CivitaiInfo } from "../types";

const cache = new Map<string, CivitaiInfo | null>();
const pending = new Map<string, Promise<CivitaiInfo | null>>();
const queue: (() => void)[] = [];
let active = 0;
const MAX_CONCURRENT = 2;

function runNext() {
  if (active >= MAX_CONCURRENT) return;
  const job = queue.shift();
  if (job) job();
}

export function getCachedCivitai(path: string): CivitaiInfo | null | undefined {
  return cache.get(path);
}

export function fetchCivitaiInfo(path: string): Promise<CivitaiInfo | null> {
  if (cache.has(path)) return Promise.resolve(cache.get(path) ?? null);
  const existing = pending.get(path);
  if (existing) return existing;

  let resolveFn: (value: CivitaiInfo | null) => void = () => {};
  const promise = new Promise<CivitaiInfo | null>((resolve) => {
    resolveFn = resolve;
  });
  pending.set(path, promise);

  const run = () => {
    active++;
    api
      .getLoraCivitaiInfo(path)
      .then((info) => {
        cache.set(path, info);
        resolveFn(info);
      })
      .catch(() => {
        // Do not cache transient failures so a later attempt can retry.
        resolveFn(null);
      })
      .finally(() => {
        pending.delete(path);
        active--;
        runNext();
      });
  };

  if (active < MAX_CONCURRENT) run();
  else queue.push(run);
  return promise;
}

export function civitaiImageUrl(url: string, width: number): string {
  if (url.includes("/original=true/")) {
    return url.replace("/original=true/", `/width=${width}/`);
  }
  return url;
}
