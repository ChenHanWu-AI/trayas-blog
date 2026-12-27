import { allowedTags, ranges, styleRules } from './edit-rules';

// Correction is scoped to one value on the same target. Text comparisons grant no HTML privileges.
const plain = (s: string) => s.replace(/<[^<>]*>/g, '').trim();
function simpleMarkup(text: string) {
  const markup = text.match(/<[^<>]*>/g);
  return markup === null || markup.every((tag) => allowedTags.has(tag.replace(/^<\/?|>$/g, '')));
}
export type Correction = { revision: number; target: string } & (
  | { field: 'style'; property: string; exactNumber?: number }
  | { field: 'replace' | 'after' }
);
function styleCorrection(property: string, raw: unknown) {
  if (!Object.hasOwn(styleRules, property)) return;
  const field = 'style' as const;
  const rule = (
    styleRules as Record<string, { type: string; minimum?: number; maximum?: number; enum?: string[] }>
  )[property];
  const numericChoice = rule.enum?.every((v) => /^\d+$/.test(v));
  if ((rule.minimum !== undefined || numericChoice) && /\d/.test(String(raw))) {
    if (typeof raw !== 'string' && typeof raw !== 'number') return;
    const unit = ranges[property as keyof typeof ranges]?.[2];
    const value = String(raw).trim();
    const decimal = unit && value.endsWith(unit) ? value.slice(0, -unit.length).trim() : value;
    if (!/^[+-]?(?:\d*\.)?\d+$/.test(decimal)) return;
    const n = Number(decimal);
    if (
      numericChoice
        ? !rule.enum!.includes(String(n))
        : n < rule.minimum! || n > rule.maximum! || (rule.type === 'integer' && !Number.isInteger(n))
    )
      return;
    return { field, property, exactNumber: n };
  }
  return { field, property };
}
export function correctionFor(revision: number, change: any, displayed: HTMLElement): Correction | undefined {
  if (Object.keys(change).filter((k) => k !== 'ranges').length !== 2) return;
  const base = { revision, target: change.target };
  if (change.style) {
    const keys = Object.keys(change.style);
    if (keys.length === 1) {
      const rule = styleCorrection(keys[0], change.style[keys[0]]);
      if (rule) return { ...base, ...rule };
    }
    return;
  }
  const field = Object.hasOwn(change, 'replace') ? 'replace' : 'after';
  const text = plain(change[field]);
  if (!text) return;
  if (field === 'replace' && text === displayed.textContent?.trim()) {
    // Infer only a single declared property on an unchanged whole text. Never render supplied CSS.
    const single = /^<span style="([a-z-]+)\s*:\s*([^;<>"]+);?">[^<>]*<\/span>$/.exec(change[field]);
    if (!single) return;
    const key = single[1].replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    const rule = styleCorrection(key, single[2]);
    if (rule) return { ...base, ...rule };
    return;
  }
  // No retry for arbitrary attributes or unknown tags in a new piece of content.
  if (simpleMarkup(change[field])) return { ...base, field };
}
export function withinCorrection(scope: Correction, previous: any, next: any) {
  if (
    next?.revision !== scope.revision ||
    Object.keys(next).length !== 2 ||
    !Array.isArray(next.changes) ||
    next.changes.length !== 1
  )
    return false;
  const change = next.changes[0];
  if (
    change?.target !== scope.target ||
    Object.keys(change).filter((k) => k !== 'ranges').length !== 2 ||
    JSON.stringify(change.ranges) !== JSON.stringify(previous.changes[0].ranges)
  )
    return false;
  const value = change[scope.field];
  if (scope.field === 'style') {
    const corrected = value?.[scope.property];
    return (
      !!value &&
      Object.keys(value).length === 1 &&
      Object.hasOwn(value, scope.property) &&
      (typeof corrected === 'string' || typeof corrected === 'number') &&
      (scope.exactNumber === undefined || String(corrected) === String(scope.exactNumber))
    );
  }
  return (
    typeof value === 'string' &&
    value.length <= 4000 &&
    simpleMarkup(value) &&
    plain(value) === plain(previous.changes[0][scope.field])
  );
}
