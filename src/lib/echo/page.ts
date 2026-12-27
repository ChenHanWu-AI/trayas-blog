// The document this script was loaded into.
export const lang = document.documentElement.lang === 'en' ? 'en' : 'zh';
export const tr = (zh: string, en: string) => (lang === 'en' ? en : zh);
export const article = document.querySelector('article.post');
