// What the model may call and how each tool is described. Execution stays with the registry in the loop.
import type { ToolName } from './run-facts';

export type Tool = {
  name: ToolName;
  description: string;
  inputSchema: any;
  execute: (args: Record<string, unknown>) => Promise<any>;
};

export const toolHelp: Record<ToolName, string> = {
  edit_view:
    '只在要求改变本站显示时调用。同一目标合并为一项，replace 可以同时带 style。无法实现时说明限制，不能用其他属性或隐藏代替删除。撤销 last 或 turn 必须从 recentEdits 或块的 lastChange 核对动作并复制 changeId，目标变更未发生或不能确认时不撤销，不可改用 all。undo:last 配合顶层 target 可撤销该块最近独立操作。undo:turn 撤回最近一次编辑请求。复制最新 view.revision，使用 changes 或 undo 二选一。段落取 view.selected 或明确指定的块，继续编辑参考 view.lastTarget 和 current，目标不明先问。仅改外观如 {"target":"b…","style":{"fontWeight":"700"}}，不重发文字，不写 HTML 属性。文字颜色用 style.color，#rrggbb，参考 computed 或页面背景，浅底用深色，深底用浅色，对比度至少 4.5。背景自动配字色。尺寸用 px 数字，行高无单位。样式也可用于 view.regions 的键，page 指网页，display 仅限 chapters/toc。改内容用 replace 传目标范围的新文字或 after 传下方注释，二选一。appendOnly 段不可替换。成功时简述，不重复执行。',
  navigate_page:
    '只在明确要求进入站内页面时用。问入口只给路径。home 首页、tags 标签列表、about 关于、series 系列目录、solutions 方案目录、posts 全部文章、privacy 隐私、contribute 投稿。栏目使用列表返回的路径。',
  switch_language: '只切换目标页语言。要先去别页时必须先到达。询问方法或翻译句子时不用。',
  open_search: '会打开面板。只用于查文章，关键词去掉后续操作，目标不明先问。',
  open_article:
    '只使用listedArticles（当前页前十篇，按显示顺序）或当前候选的精确路径，多篇不明确先问。目录用 navigate_page。',
  list_solutions: '只列方案，进入目录用 navigate_page。',
  list_series: '只列章节和路径，不打开目录。',
  list_columns: '查栏目编号、名称、简介和已发布篇数。count 为 0 表示建设中，不可跳转。',
  get_current_article: '查本篇标题和目录，已知不重复读。',
  get_reading_context:
    '空参数读位置。offset:0 列段落和批注；按 target、nextOffset 续读指定块和格式。选区足够时直接回答。',
  jump_to_section: '明确要求滚动才用当前目录的 ID。',
  navigate_chapter: '仅相邻已发布章，不用于小节。',
  get_article_content: '整篇总结取一次正文，选区解释无需全文。',
  get_section_content: '只读所需小节，不能代替跳转。',
  get_sources: '只查文章来源。',
};

export const editDescription =
  '临时编辑。默认修改整个选区，直接给 target 和 style 或 replace（仅片段新文字）。指定其中的词用 ranges 的 exact，不要算偏移。重复词加 occurrence（选区内从 1 开始），不可猜 start。after 在段下加注，同段批注按各自 n 编号编辑。failedEdit 表示刚才修改未生效，无需撤销，勿回退早先成功操作。';

export function definition(tool: Tool) {
  const parameters = structuredClone(tool.inputSchema);
  if (
    tool.name === 'get_reading_context' ||
    tool.name === 'get_article_content' ||
    tool.name === 'get_section_content'
  ) {
    parameters.properties.version = {
      type: 'string',
      enum: ['current', 'original'],
      description: '当前呈现含译文用 current，查作者原文用 original。',
    };
    if (tool.name === 'get_reading_context') {
      parameters.properties.target = {
        type: 'string',
        description: '按段落或批注 ID 续读。省略时列出段落。',
      };
      parameters.properties.structure = {
        type: 'boolean',
        description: '仅列当前正文标题、列表、表格、代码及插图结构，使用 offset 分页。',
      };
      parameters.properties.offset = {
        type: 'integer',
        minimum: 0,
        description: '从 nextOffset 继续。指定 target 时按字符，否则按段落。',
      };
    }
  }
  if (tool.name === 'navigate_page' || tool.name === 'open_article')
    parameters.properties.continuesPrevious = {
      type: 'boolean',
      description: '本句回答了上一轮澄清且跨页后仍需继续原请求时设 true。独立请求或改口时省略。',
    };
  if (tool.name === 'switch_language') {
    parameters.properties.expectedPage = {
      type: 'string',
      description: '前一步应到达的页面键或路径；只切本页时填写本页路径。',
    };
    parameters.required.push('expectedPage');
  }
  return {
    type: 'function',
    function: { name: tool.name, description: tool.description + ' ' + toolHelp[tool.name], parameters },
  };
}
