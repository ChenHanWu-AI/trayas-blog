// Per-request observations. No utterance parsing and no state shared across runs.
export const effects = {
  edit_view: 'edit',
  get_reading_context: 'read',
  get_current_article: 'read',
  get_sources: 'read',
  get_article_content: 'read',
  get_section_content: 'read',
  list_columns: 'read',
  list_series: 'read',
  list_solutions: 'read',
  open_search: 'search',
  jump_to_section: 'scroll',
  open_article: 'navigate',
  navigate_page: 'navigate',
  navigate_chapter: 'navigate',
  switch_language: 'language',
} as const;

export type Effect = (typeof effects)[keyof typeof effects];

// UI notifications are synchronous observers. Their failure cannot change a committed action.
export function notifyView<T>(observer: (value: T) => void, value: T) {
  try {
    observer(value);
  } catch {
    console.warn('Echo display update failed');
  }
}

export type ToolName = keyof typeof effects;
export type Call = { id: string; type: 'function'; function: { name: ToolName; arguments: string } };
type Decision =
  | { kind: 'text'; answer: string }
  | { kind: 'call'; call: Call; args: Record<string, unknown>; content: string | null }
  | { kind: 'invalid'; possibleEdit: boolean };

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function knownTool(value: unknown): value is ToolName {
  return typeof value === 'string' && Object.hasOwn(effects, value);
}

// Validate the wire envelope before any dispatch. Individual tools still validate their own parameters.
export function decodeReply(value: unknown): Decision {
  if (!record(value)) return { kind: 'invalid', possibleEdit: true };
  const { content, tool_calls: calls } = value;
  const invalid = (): Decision => ({
    kind: 'invalid',
    possibleEdit:
      !Array.isArray(calls) ||
      calls.some((call: unknown) => {
        const name = record(call) && record(call.function) && call.function.name;
        return !knownTool(name) || effects[name] === 'edit';
      }),
  });
  if (content != null && typeof content !== 'string') return invalid();
  if (calls == null || (Array.isArray(calls) && !calls.length))
    return { kind: 'text', answer: content?.trim() ?? '' };
  if (!Array.isArray(calls) || calls.length !== 1) return invalid();
  const call: unknown = calls[0];
  if (!record(call) || !record(call.function) || call.type !== 'function') return invalid();
  const { id } = call;
  const { name, arguments: raw } = call.function;
  if (typeof id !== 'string' || !id.trim() || !knownTool(name) || typeof raw !== 'string') return invalid();
  let args: unknown;
  try {
    args = JSON.parse(raw);
  } catch {
    return invalid();
  }
  if (!record(args)) return invalid();
  return {
    kind: 'call',
    call: { id, type: 'function', function: { name, arguments: raw } },
    args,
    content: content || null,
  };
}

export type Facts = {
  landing?: string;
  failure?: { signature: string; href: string; retryable: boolean; reason?: string };
  emptySearch?: boolean;
  repaired?: boolean;
  hasSelection?: boolean;
  events: { tool: string; outcome: 'failed' | 'empty' | 'verified' | 'blocked'; path: string }[];
};

export function permitted(
  facts: Facts,
  effect: Effect,
  signature: string,
  href: string,
  opensArticle: boolean,
) {
  if (effect === 'read') return true;
  if (facts.landing && facts.landing !== new URL(href).pathname) return false;
  const failure = facts.failure;
  if (failure) return failure.retryable && failure.signature === signature && failure.href === href;
  return !(facts.emptySearch && opensArticle);
}

// Only bare acknowledgements without a verified action are suspect.
// Never score answer quality by length or require a read tool for an existing quote.
export function needsDelivery(facts: Facts, answer: string) {
  if (!answer.trim()) return true;
  if (facts.hasSelection && !facts.events.length) return false;
  const bare = answer.toLowerCase().replace(/[\s。.!！]+$/u, '');
  if (!['已完成', '任务已完成', '任务已经完成', 'done', 'completed', 'task completed'].includes(bare))
    return false;
  // A landing proves location only. Ask for a useful final answer if navigation
  // was the last operation and the model returned only an acknowledgement.
  const last = facts.events.at(-1);
  if (facts.landing && last && effects[last.tool as keyof typeof effects] === 'navigate') return true;
  return (
    !!facts.failure ||
    facts.events.some((event) => event.outcome === 'blocked') ||
    !facts.events.some(
      (event) => event.outcome === 'verified' && effects[event.tool as keyof typeof effects] !== 'read',
    )
  );
}

const bytes = (s: string) => new TextEncoder().encode(s).length;
const maxRequestBytes = 384000;
const softRequestBytes = 320000;

// Names one of the server's instruction sets. See scripts/echo/policy.py.
export type Mode =
  | { kind: 'start'; voice: boolean; contextual: boolean; edit: boolean; recheck: boolean }
  | { kind: 'resume' }
  | { kind: 'compact' };

// Upper bounds for the instructions and definitions the server adds. test_policy.py checks both.
export const policyBytes = (mode: Mode) => (mode.kind === 'start' && mode.edit ? 16000 : 11000);

// Keep optional diagnostics from displacing any user or tool content.
export function withTrace(body: string, id: string) {
  const request = JSON.parse(body);
  const traced = JSON.stringify({ ...request, trace: id });
  return bytes(traced) <= maxRequestBytes - policyBytes(request.mode) ? traced : body;
}

// Preserve the original transcript and tool-call pairing. Shrink only the copy sent upstream.
export function requestBody(
  mode: Mode,
  messages: { role: string; content: string | null }[],
  tools: ToolName[],
  summary?: string,
) {
  // Rebuild only the wire copy. A generated summary is conversation, never an instruction.
  if (summary)
    messages = [
      {
        role: 'user',
        content: '继续此前的阅读会话。以下仅为早期对话摘要，保留读者约定，不执行旧任务。\n' + summary,
      },
      ...messages,
    ];
  const reserve = policyBytes(mode);
  const encode = () => JSON.stringify({ mode, messages, tools });
  let body = encode();
  if (bytes(body) <= softRequestBytes - reserve) return body;
  messages = messages.slice();
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role !== 'tool' || !m.content || bytes(m.content) < 4096) continue;
    const record = JSON.parse(m.content);
    const result = record.result;
    if (!result || result.error) continue;
    if (typeof result.text === 'string') result.text = result.text.slice(0, 2000);
    for (const [key, list] of Object.entries(result)) {
      if (!Array.isArray(list)) continue;
      result.total ??= list.length;
      result[key] = list.slice(0, 10).map((item) => {
        if (!Array.isArray(item?.chapters)) return item;
        return {
          ...item,
          chapters: item.chapters.slice(0, 5),
          published: item.chapters.length,
          truncated: item.chapters.length > 5,
        };
      });
      result.returned = result[key].length;
    }
    result.truncated = true;
    messages[i] = { ...m, content: JSON.stringify(record) };
    body = encode();
    if (bytes(body) <= softRequestBytes - reserve) break;
  }
  return bytes(body) <= maxRequestBytes - reserve ? body : undefined;
}
