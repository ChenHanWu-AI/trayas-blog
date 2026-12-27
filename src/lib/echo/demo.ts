import { tr } from './page';
import type { Run } from './run';

// No model key needed. Only these explicit UI buttons can start a fixed sequence.
export function demoStep(run: Run) {
  const call = (name: string, args: object) => ({
    tool_calls: [
      {
        id: 'local' + run.step,
        type: 'function',
        function: { name, arguments: JSON.stringify(args) },
      },
    ],
  });
  const last = run.messages.at(-1)!;
  const result = last.role === 'tool' ? JSON.parse(last.content!).result : {};
  if (result.error) throw Error(result.error);
  if (run.demo === 'search') {
    if (!run.step) return call('open_search', { query: 'Harness' });
    if (run.step === 1) {
      const match = result.results.find((item: any) => !item.weak);
      if (!match) throw Error(tr('没有匹配文章', 'No matching article'));
      return call('open_article', { url: match.url });
    }
  } else {
    if (!run.step) return call('navigate_page', { page: 'tags' });
    if (run.step === 1) return call('switch_language', { language: run.demo, expectedPage: 'tags' });
  }
  return { content: tr('本地试跑完成 · ', 'Local run complete · ') + document.title };
}
