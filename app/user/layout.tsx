// Placeholder layout — the user area is not built yet.
// Access is still gated by proxy.ts (unauthenticated users are redirected).
export default function UserLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
