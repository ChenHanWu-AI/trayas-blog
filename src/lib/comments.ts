// Optional, same-origin Artalk. No requests unless the mount is rendered.
const mount = document.querySelector<HTMLElement>('#artalk');
if (mount) {
  function load() {
    if (!mount) return;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/artalk/dist/Artalk.css';
    document.head.append(css);
    const script = document.createElement('script');
    script.src = '/artalk/dist/Artalk.js';
    script.onload = () => {
      (window as any).Artalk.init({
        el: '#artalk',
        site: mount.dataset.site,
        server: '/artalk',
        pageKey: mount.dataset.commentKey || location.pathname.replace(/^\/en\//, '/'),
        pageTitle: document.title,
        locale: document.documentElement.lang.startsWith('en') ? 'en-US' : 'zh-CN',
        darkMode: 'auto',
      });
    };
    script.onerror = () => {
      mount.textContent = document.documentElement.lang === 'en' ? 'Comments unavailable' : '评论暂不可用';
    };
    document.head.append(script);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    },
    { rootMargin: '400px' },
  );
  observer.observe(mount);
}
