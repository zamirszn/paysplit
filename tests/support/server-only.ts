// Test-only stand-in for the `server-only` marker package. Vitest runs outside
// Next's `react-server` condition, where the real package throws eagerly on
// import. Next.js still enforces the real guard in client bundles.
export {};
