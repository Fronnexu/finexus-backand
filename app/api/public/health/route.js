export const dynamic = 'force-dynamic';
export async function GET() {
  return new Response(
    JSON.stringify({
      ok: true,
      name: 'finexus-api',
      now: new Date().toISOString(),
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}
export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
