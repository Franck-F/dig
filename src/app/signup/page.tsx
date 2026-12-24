import { redirect } from 'next/navigation';

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextQuery = nextPath ? `&next=${encodeURIComponent(nextPath)}` : '';
  redirect(`/login?mode=signup${nextQuery}`);
}
