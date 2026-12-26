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
let landing: { y: number; limit: number } | undefined;
let released = false;

export function readingSection(links: HTMLAnchorElement[]) {
  const id = headingId(location.hash);
  if (fragment !== id) {
    fragment = id;
    landing = undefined;
    released = false;
  }
  const limit = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const bottom = Math.ceil(scrollY) >= limit;
  // On resize the browser may clamp the old offset or stay pinned to the end.
  if (landing) {
    const pinned = bottom && Math.abs(landing.y - landing.limit) <= 1 && limit !== landing.limit;
    if (!pinned && Math.abs(scrollY - Math.min(landing.y, limit)) > 1) released = true;
  }
  const target = !released && fragment && links.find((link) => headingId(link.hash) === fragment);
  if (target) {
    const heading = document.getElementById(fragment);
    if (heading) {
      const top = heading.getBoundingClientRect().top;
      const margin = parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
      if (
        Math.abs(top - margin) <= 2 ||
        ((bottom || landing !== undefined) && top >= margin - 2 && top < innerHeight)
      ) {
        landing = { y: scrollY, limit };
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
