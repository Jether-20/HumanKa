// Placeholder layout — the admin area is out of scope for the auth task.
// Access is still gated by proxy.ts (unauthenticated users are redirected).
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
