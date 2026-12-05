/** Counted per session instead of per address: a whole room or school shares one IP. */
export const perSession = (limit: number) => ({
  default: { ttl: 60_000, limit, getTracker: (request: Record<string, any>) => String(request.headers.cookie) },
});
