import { expireTasks } from "@/lib/task-expiry";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const count = await expireTasks();
  return Response.json({ expired: count });
}
