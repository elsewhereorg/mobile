/**
 * Runtime configuration from EXPO_PUBLIC_* env vars (inlined at build time).
 * With no API URL set, the app runs entirely against the in-memory mock repository.
 */
const rawApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim() ?? '';

export const config = {
  /** Base URL of the Django backend, e.g. https://elsewhere.example (no trailing /api). */
  apiUrl: rawApiUrl.replace(/\/+$/, ''),
  useMocks: rawApiUrl === '' || process.env.EXPO_PUBLIC_USE_MOCKS === '1',
  /** Simulated network latency for the mock repository, in ms. */
  mockLatencyMs: Number(process.env.EXPO_PUBLIC_MOCK_LATENCY_MS ?? 350),
} as const;
