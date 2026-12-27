import type { ToolName } from './run-facts';

// The server owns descriptions and parameter schemas. The page owns execution and its own checks.
export type Tool = {
  name: ToolName;
  execute: (args: Record<string, unknown>) => Promise<any>;
};
