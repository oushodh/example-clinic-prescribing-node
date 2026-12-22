import { Oushodh } from "@oushodh/sdk";
import type { SearchResult } from "@oushodh/sdk";

/** The one SDK call this example makes. Tests pass a fake with the same shape. */
export interface Api {
  search(q: string, params?: { limit?: number }): Promise<SearchResult>;
}

/** The key comes from OUSHODH_API_KEY. The SDK retries 429 rate_limited (with Retry-After), 5xx and network errors itself. */
export function createClient(): Oushodh {
  return new Oushodh({ baseUrl: process.env.OUSHODH_BASE_URL || undefined, maxRetries: 2, timeout: 8_000 });
}
