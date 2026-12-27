import { checkValue, choices, colors, ranges, requireValid, styleRules } from './edit-rules';

export type Undo = () => void;

function light(rgb: string) {
  const linear = (n: number) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = rgb.startsWith('#')
    ? rgb
        .slice(1)
        .match(/../g)!
        .map((x) => parseInt(x, 16))
    : rgb
        .match(/[0-9]+/g)!
        .slice(0, 3)
        .map(Number);
  return 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
}
function background(node: HTMLElement) {
  while (node !== document.body && getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)')
    node = node.parentElement!;
  return getComputedStyle(node).backgroundColor;
}
export function appearance(node: HTMLElement) {
  const css = getComputedStyle(node);
  return {
    color: css.color,
    backgroundColor: background(node),
    fontSize: css.fontSize,
    fontWeight: css.fontWeight,
    fontStyle: css.fontStyle,
    textDecoration: css.textDecorationLine,
  };
}
export function applyStyle(node: HTMLElement, style: Record<string, any>, id: string, undo: Undo[]) {
  const page = id === 'page';
  // toggleAttribute checks presence first, synchronizing lazy CSSOM writes in Chromium.
  if (!node.hasAttribute('style'))
    undo.push(() => {
      if (!node.style.length) node.toggleAttribute('style', false);
    });
  const set = (key: string, value: string) => {
    const old = node.style.getPropertyValue(key),
      priority = node.style.getPropertyPriority(key);
    undo.push(() => (old ? node.style.setProperty(key, old, priority) : node.style.removeProperty(key)));
    node.style.setProperty(key, value);
  };
  for (const [key, value] of Object.entries(style)) {
    const css = key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
    if (key === 'gridColumns') {
      requireValid(
        node.matches('section,.layer-index,.page-body'),
        'gridColumns requires a grid-capable region',
      );
      const { minimum, maximum } = styleRules.gridColumns;
      checkValue(
        Number.isInteger(value) && value >= minimum && value <= maximum,
        'gridColumns must be an integer from ' + minimum + ' to ' + maximum,
      );
      set('display', 'grid');
      set('grid-template-columns', 'repeat(' + value + ',minmax(0,1fr))');
    } else if (colors.includes(key)) {
      checkValue(typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value), key + ' requires #rrggbb');
      set(css, value);
    } else if (Object.hasOwn(ranges, key)) {
      const [min, max, unit] = ranges[key as keyof typeof ranges];
      requireValid(!page || key !== 'maxWidth', 'maxWidth is not available on page');
      const constraint = key + ' requires a number from ' + min + ' to ' + max + unit;
      // A well-formed but impossible value must not be silently clamped on retry.
      if (typeof value === 'number') requireValid(value >= min && value <= max, constraint);
      checkValue(Number.isFinite(value), constraint);
      set(css, value + unit);
      if ((page || id === 'main') && key === 'fontSize') set('--echo-font', value + unit);
      if (id === 'article' && key === 'maxWidth') {
        const parent = node.parentElement!;
        const previous = parent.style.getPropertyValue('--echo-width');
        const inline = parent.hasAttribute('style');
        undo.push(() => {
          parent.style.setProperty('--echo-width', previous);
          if (!inline && !parent.style.length) parent.toggleAttribute('style', false);
        });
        parent.style.setProperty('--echo-width', value + unit);
      }
    } else {
      const allowed = choices[key as keyof typeof choices];
      checkValue(allowed.includes(value), key + ' must be one of ' + allowed.join(', '));
      if (key === 'display') {
        requireValid(['chapters', 'toc'].includes(id), 'Only reading sidebars can collapse');
        const wasCollapsed = node.hasAttribute('data-echo-collapsed');
        undo.push(() => node.toggleAttribute('data-echo-collapsed', wasCollapsed));
        node.toggleAttribute('data-echo-collapsed', value === 'none');
        if (value === 'revert') {
          const old = node.style.display;
          undo.push(() => {
            node.style.display = old;
          });
          node.style.removeProperty('display');
          continue;
        }
      }
      set(css, value);
    }
  }
  if (style.backgroundColor && !style.color)
    set('color', light(style.backgroundColor) > 0.18 ? '#000000' : '#ffffff');
  if (page && (style.backgroundColor || style.color)) {
    const css = getComputedStyle(node);
    const bg = css.backgroundColor,
      ink = css.color;
    set('--bg', bg);
    for (const key of ['--ink', '--line-strong']) set(key, ink);
    for (const [key, pct] of Object.entries({
      '--ink-2': 87,
      '--ink-3': 80,
      '--ink-4': 75,
      '--soft': 7,
      '--line': 23,
      '--line-2': 15,
      '--accent-soft': 12,
    }))
      set(key, 'color-mix(in srgb, ' + ink + ' ' + pct + '%, ' + bg + ')');
    const accent = light(bg) > 0.18 ? '#164aa5' : '#a6ceff';
    set('--accent', accent);
    set('--accent-deep', accent);
  }
  if (style.backgroundColor || style.color) {
    const bg = background(node);
    const a = light(bg),
      b = light(getComputedStyle(node).color);
    checkValue(
      (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
      'Insufficient text contrast (minimum 4.5 against ' + bg + ')',
    );
  }
}
