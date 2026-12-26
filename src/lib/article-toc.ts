import { headingId, landingChanges, readingSection, resetLanding } from './reading-position';

const entries = Array.from(document.querySelectorAll<HTMLAnchorElement>('#toc-list a'))
  .map((link) => ({ link, heading: document.getElementById(headingId(link.hash)) }))
  .filter((item) => item.heading);

if (entries.length) {
  const switches = document.querySelectorAll<HTMLAnchorElement>('.reader-open, .mode-switch');
  const links = entries.map((item) => item.link);
  for (const link of links) {
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (headingId(link.hash) === headingId(location.hash)) {
        resetLanding();
        requestAnimationFrame(update);
      }
    });
  }
  let current: HTMLAnchorElement | undefined;
  const update = () => {
    const selected = readingSection(links);
    const active = selected ?? links[0];
    const hash = selected?.hash ?? '';
    for (const link of switches) if (link.hash !== hash) link.hash = hash;
    if (active === current) return;
    for (const { link } of entries) {
      link.classList.toggle('cur', link === active);
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    current = active;
    const nav = active.closest<HTMLElement>('.reader-sections');
    if (nav && nav.clientHeight > 0) {
      const delta = active.getBoundingClientRect().top - nav.getBoundingClientRect().top;
      if (delta < 0 || delta + active.offsetHeight > nav.clientHeight) {
        nav.scrollTop += delta - nav.clientHeight / 2;
      }
    }
  };
  update();
  // Font swaps can shift the target after the browser's initial fragment jump.
  const initial = entries.find((item) => headingId(item.link.hash) === headingId(location.hash))?.heading;
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (initial && navigation?.type === 'navigate') {
    const controller = new AbortController();
    for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
      window.addEventListener(event, () => controller.abort(), { signal: controller.signal, passive: true });
    }
    document.fonts.ready.then(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      if (initial.matches(':target')) {
        initial.scrollIntoView({ behavior: 'instant' });
        update();
      }
    });
  }
  landingChanges.addEventListener('change', update);
  window.addEventListener('hashchange', update);
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
}

export {};
