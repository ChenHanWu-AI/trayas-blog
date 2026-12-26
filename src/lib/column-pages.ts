import { COLUMNS } from '../content.config';

export const PAGE_SIZE = 12;

export function extraPages(posts: { data: { column: string } }[]) {
  return COLUMNS.flatMap((col) => {
    const count = posts.filter((p) => p.data.column === col.id).length;
    const totalPages = Math.ceil(count / PAGE_SIZE);
    return Array.from({ length: Math.max(0, totalPages - 1) }, (_, i) => ({
      params: { column: col.id, page: String(i + 2) },
      props: { col, page: i + 2, totalPages },
    }));
  });
}
