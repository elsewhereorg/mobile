/**
 * Runtime configuration from EXPO_PUBLIC_* env vars (inlined at build time).
 * The server itself is chosen in the app (welcome screen); see core/server.ts.
 */
export const config = {
  /** Pre-fills the welcome screen's server field, e.g. http://localhost:8000. */
  defaultServerUrl: process.env.EXPO_PUBLIC_API_URL?.trim() ?? '',
  /** Run on the in-memory mock backend instead of a real server. */
  useMocks: process.env.EXPO_PUBLIC_USE_MOCKS === '1',
  /** Simulated network latency for the mock repository, in ms. */
  mockLatencyMs: Number(process.env.EXPO_PUBLIC_MOCK_LATENCY_MS ?? 350),
} as const;
