// Placeholder route — admin user detail is out of scope for the auth task.
export default async function AdminUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <div className="p-6">Admin user {id} — coming soon.</div>;
}
