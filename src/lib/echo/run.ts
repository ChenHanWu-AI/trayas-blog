import type { Call, Facts, Mode } from './run-facts';

export type Turn = { role: string; content: string | null; tool_calls?: Call[]; tool_call_id?: string };
export type Trace = { id: string; stage: string; confirmed?: string; unverified?: boolean };
export const newTrace = (): Trace => ({ id: crypto.randomUUID(), stage: 'prepare' });
export type Run = {
  trace: Trace;
  deadline: number;
  allowIgnore: boolean;
  facts: Facts;
  mode: Mode;
  messages: Turn[];
  seen: string[];
  step: number;
  demo: string;
  question: string;
  summary?: string;
  priorRequest?: string;
};
export type Pending = {
  run: Run;
  call: Call;
  href: string;
  language: string;
  expires: number;
  listening?: boolean;
};
