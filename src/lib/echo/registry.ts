import { provideTools } from '../webmcp';
import { bodyText } from '../webmcp-content';
import type { createView } from './editor';
import { article } from './page';
import { effects, type ToolName } from './run-facts';
import type { Tool } from './tools';

export function createRegistry(
  search: (query: string) => Promise<unknown>,
  close: () => void,
  view: ReturnType<typeof createView>,
  edit: Tool['execute'],
) {
  const registry = new Map<ToolName, Tool>();
  // The browser tools still do the schema, catalog, section and origin checks.
  // Defer navigation until the continuation has been stored successfully.
  provideTools(
    search,
    close,
    {
      registerTool(value) {
        const tool = value as Tool;
        if (Object.hasOwn(effects, tool.name)) registry.set(tool.name, tool);
      },
    },
    () => {},
  );
  // Only this private adapter accepts presentation and paging arguments.
  for (const name of ['get_article_content', 'get_section_content', 'get_reading_context'] as const) {
    const tool = registry.get(name);
    if (!tool) continue;
    registry.set(name, {
      ...tool,
      async execute(args) {
        if (name === 'get_reading_context') {
          const position = await tool.execute({});
          return Object.keys(args).length ? { ...position, ...view.inspect(args) } : position;
        }
        const { version = 'current', ...originalArgs } = args;
        if (version !== 'current' && version !== 'original') return { error: 'Invalid reading version' };
        const result = await tool.execute(originalArgs);
        if (result.error || !article || version === 'original' || !article.querySelector('[data-echo-patch]'))
          return { ...result, version };
        return { id: result.id, version, ...bodyText(article as HTMLElement, result.id, true) };
      },
    });
  }
  // Internal only: do not expose editing to document.modelContext.
  registry.set('edit_view', {
    name: 'edit_view',
    execute: edit,
  });
  return registry;
}
