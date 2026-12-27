// What a temporary edit may contain. Everything else is refused.
export const colors = ['color', 'backgroundColor'];
export const ranges = {
  fontSize: [13, 32, 'px'],
  lineHeight: [1.3, 2.8, ''],
  letterSpacing: [0, 4, 'px'],
  maxWidth: [320, 1800, 'px'],
  borderRadius: [0, 36, 'px'],
  padding: [0, 32, 'px'],
  gap: [0, 48, 'px'],
} as const;
export const choices = {
  fontFamily: ['serif', 'sans-serif', 'monospace', 'system-ui'],
  fontWeight: ['400', '500', '600', '700'],
  textAlign: ['left', 'center', 'right', 'justify'],
  fontStyle: ['normal', 'italic'],
  textDecoration: ['underline', 'none'],
  display: ['none', 'revert'],
};
// The values accepted here must equal the style schema in scripts/echo/tools.json.
export const styleRules = {
  gridColumns: { type: 'integer', minimum: 1, maximum: 4 },
  ...Object.fromEntries(colors.map((k) => [k, { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }])),
  ...Object.fromEntries(
    Object.entries(ranges).map(([k, [minimum, maximum]]) => [k, { type: 'number', minimum, maximum }]),
  ),
  ...Object.fromEntries(Object.entries(choices).map(([k, values]) => [k, { type: 'string', enum: values }])),
};
const tags =
  'b strong i em small mark u s sub sup ruby rt rp br code pre p ul ol li blockquote table thead tbody tr td th';
export const allowedTags = new Set(tags.split(' '));
export function requireValid(ok: unknown, message = 'Invalid edit'): asserts ok {
  if (!ok) throw Error(message);
}
// A bad value may be corrected. Identity, policy, state and batch failures are terminal.
export class InvalidValue extends Error {}
export function checkValue(ok: unknown, message: string) {
  if (!ok) throw new InvalidValue(message);
}
export function keys(obj: any, allowed: string[]) {
  requireValid(
    obj &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      Object.keys(obj).every((k) => allowed.includes(k)),
  );
}
