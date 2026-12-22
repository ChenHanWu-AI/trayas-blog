// Short pages can place several heading targets at the same scroll offset.
export function headingId(hash: string) {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    // A malformed incoming link must not break the reader.
    return '';
  }
}

let fragment = headingId(location.hash);
let landing: number | undefined;
let released = false;

export function readingSection(links: HTMLAnchorElement[]) {
  const id = headingId(location.hash);
  if (fragment !== id) {
    fragment = id;
    landing = undefined;
    released = false;
  }
  if (landing !== undefined && Math.abs(scrollY - landing) > 1) released = true;
  const bottom = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight;
  const target = !released && fragment && links.find(link => headingId(link.hash) === fragment);
  if (target) {
    const heading = document.getElementById(fragment);
    if (heading) {
      const top = heading.getBoundingClientRect().top;
      const margin = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
      if (Math.abs(top - margin) <= 2 || (bottom && top >= margin - 2 && top < innerHeight)) {
        landing = scrollY;
        return target;
      }
    }
  }
  if (scrollY <= 0) return;
  let active: HTMLAnchorElement | undefined;
  for (const link of links) {
    const heading = document.getElementById(headingId(link.hash));
    if (!heading || heading.getBoundingClientRect().top > 100) break;
    active = link;
  }
  return active && bottom ? links.at(-1) : active;
}

// A repeated jump can leave both location.hash and scrollY unchanged.
export const landingChanges = new EventTarget();

export function resetLanding() {
  landing = undefined;
  released = false;
  landingChanges.dispatchEvent(new Event('change'));
}
