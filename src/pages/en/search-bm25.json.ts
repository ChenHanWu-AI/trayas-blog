import { sparseIndex } from '../../lib/search-data';

export async function GET() {
  return Response.json(await sparseIndex('en'));
}
