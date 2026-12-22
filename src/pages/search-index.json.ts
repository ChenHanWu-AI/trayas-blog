import { searchRows } from '../lib/search-data';

export async function GET() {
  const { rows, projects } = await searchRows('zh');
  return Response.json([...rows, ...projects]);
}
