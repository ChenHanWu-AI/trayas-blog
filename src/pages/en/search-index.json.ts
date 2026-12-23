import { packRow } from '../../lib/chunks.mjs';
import { searchRows } from '../../lib/search-data';

export async function GET() {
  const { rows, projects } = await searchRows('en');
  return Response.json([...rows.map(packRow), ...projects]);
}
