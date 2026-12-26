import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { load, JSON_SCHEMA } from 'js-yaml';

export function seriesDefinitions(primary, dir = join(process.cwd(), 'src/data/series')) {
  const result = [primary];
  const known = new Set([primary.id]);
  if (!existsSync(dir)) return result;
  for (const name of readdirSync(dir).sort()) {
    if (!/\.ya?ml$/.test(name)) continue;
    const data = load(readFileSync(join(dir, name), 'utf8'), { schema: JSON_SCHEMA, filename: name });
    const id = name.replace(/\.ya?ml$/, '');
    function requireField(ok, field) {
      if (!ok) throw new Error(name + ': invalid or duplicate ' + field);
    }
    function bilingual(value, field) {
      requireField(
        ['zh', 'en'].every((k) => typeof value?.[k] === 'string' && value[k].trim()),
        field,
      );
      requireField(!/[一-鿿]/.test(value.en), field + '.en');
      return { zh: value.zh.trim(), en: value.en.trim() };
    }
    requireField(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id !== 'index' && !known.has(id) && (data?.id ?? id) === id,
      'id',
    );
    known.add(id);
    requireField(
      data &&
        Object.keys(data).every((k) =>
          ['id', 'title', 'description', 'tagline', 'status', 'draft', 'modules', 'chapters'].includes(k),
        ),
      'field',
    );
    requireField(data && Array.isArray(data.chapters) && data.chapters.length, 'chapters');
    const title = bilingual(data.title, 'title');
    const lead = bilingual(data.description, 'description');
    const status = data.status ?? 'ongoing';
    requireField(['ongoing', 'completed'].includes(status), 'status');
    const groups = data.modules ?? [{ id: 'main', title, description: lead }];
    requireField(Array.isArray(groups) && groups.length, 'modules');
    const ids = new Set();
    const modules = groups.map((group, i) => {
      requireField(
        typeof group?.id === 'string' && /^[a-z0-9-]+$/.test(group.id) && !ids.has(group.id),
        'module',
      );
      ids.add(group.id);
      return {
        id: group.id,
        no: String(i + 1).padStart(2, '0'),
        title: bilingual(group.title, 'module title'),
        desc: bilingual(group.description ?? lead, 'module description'),
      };
    });
    const orders = new Set();
    const chapters = data.chapters.map((chapter) => {
      const order = chapter?.order;
      const module = chapter?.module ?? modules[0].id;
      requireField(Number.isSafeInteger(order) && order >= 0 && !orders.has(order), 'order');
      requireField(ids.has(module), 'chapter module');
      requireField(
        Object.keys(chapter).every((k) => ['order', 'module', 'title'].includes(k)),
        'chapter field',
      );
      orders.add(order);
      return { order, module, title: bilingual(chapter.title, 'chapter title') };
    });
    let previous = -1;
    for (const c of [...chapters].sort((a, b) => a.order - b.order)) {
      const index = modules.findIndex((m) => m.id === c.module);
      requireField(index >= previous, 'module order');
      previous = index;
    }
    requireField(data.draft === undefined || typeof data.draft === 'boolean', 'draft');
    if (!data.draft)
      result.push({
        id,
        title,
        lead,
        tagline: bilingual(data.tagline ?? title, 'tagline'),
        status,
        modules,
        chapters,
        poster: undefined,
      });
  }
  return result;
}

export function chapterOrders(definitions) {
  return Object.fromEntries(definitions.map((s) => [s.id, s.chapters.map((c) => c.order)]));
}
