import { tr } from './page';

// Describes measured results only, never what the model says it did.
export function editReceipt(outcomes: any) {
  return outcomes
    ?.map((o: any) => {
      const labels: Record<string, string> = {
        fontSize: '字号',
        color: '文字颜色',
        backgroundColor: '背景色',
        fontWeight: '字重',
        lineHeight: '行高',
      };
      const fields = Object.entries(o.actual)
        .map(([k, v]) =>
          k === 'gridColumns' ? tr('实际 ' + v + ' 列', v + ' columns') : tr(labels[k] || k, k) + ' ' + v,
        )
        .join(', ');
      const label =
        o.operation === 'append'
          ? tr('已追加批注', 'Note added')
          : o.operation === 'replace'
            ? tr('已替换文字', 'Text replaced')
            : tr('已调整', 'Styled');
      return (
        (o.status === 'adapted' ? tr('已适配屏幕', 'Adapted to screen') : label) +
        (fields ? ' · ' + fields : '')
      );
    })
    .join(' / ');
}
