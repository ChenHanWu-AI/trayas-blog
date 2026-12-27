// Compiled by tsc. Browser hits must not promise offsets from either coordinate system.
import type { searchBoth } from '../src/lib/chunks.mjs';

type HitChunk = NonNullable<ReturnType<typeof searchBoth>[number]['chunk']>;
type Assert<T extends true> = T;
export type HasReadingFields = Assert<
  HitChunk extends { text: string; anchor: string; path: string } ? true : false
>;
export type NoAssumedOffsets = Assert<
  Extract<'start' | 'end' | 'from' | 'to', keyof HitChunk> extends never ? true : false
>;
