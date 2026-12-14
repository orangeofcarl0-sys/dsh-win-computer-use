/**
 * tool-defs/task.js —— 委派组工具定义（computer_task）。
 */
import { runComputerTask } from '../task.js'
import { OUT } from './shared.js'

/** ── 委派组：computer_task（把一段桌面操作交给一次性子 agent，主上下文只吃一条结果） ── */
export function taskToolDefs(ctx, cfg, wrap) {
  return [
  {
    name: 'computer_task',
    description:
      '把一段桌面操作委派给一次性子 agent：主上下文只收到一条紧凑结果（≤300 字 + 证据列表），'
      + '中间的观察树/截图/回执都留在子上下文里随运行结束丢弃。适合"多步、过程噪声大"的操作'
      + '（如"打开记事本把三行文字存到 X 路径""在资源管理器里把 A 移到 B"）。\n'
      + '子 agent 应只通过桌面工具完成任务，且必须以 JSON 收尾（{ok, summary, evidence}），宿主按 schema 校验。'
      + '工具集能否限制取决于宿主：0.1.5 的 toolFilter 可限定；0.2.2 的 subagents 没有该参数，子 agent 可能拥有与父会话同级的能力（回执会写明）。'
      + '默认继承当前模型与推理档，可用 model / model_effort 降档。\n'
      + '拿到结果后建议用 computer_verify 或 screen_observe 做一次廉价复核。'
      + '宿主未提供子 agent 能力时本工具会返回委派配方（不执行操作）。',
    parameters: {
      goal: { type: 'string', required: true, description: '要完成的操作目标（含具体路径/名称等要素）。' },
      success_criteria: { type: 'string', description: '可选：完成判据（子 agent 据此自评，并作为证据要求）。' },
      constraints: { type: 'string', description: '可选：附加约束（如"不要改动其它文件""保留原窗口"）。' },
      timeout_min: { type: 'integer', description: '可选：超时分钟数（默认取 taskTimeoutMin，默认 5；1-60）；到点取消子任务并返回失败。' },
      model: { type: 'string', description: '可选：子 agent 使用的模型 id（默认继承当前）。' },
      model_effort: { type: 'string', description: '可选：子 agent 推理档（如 low/medium/high；默认继承当前）。' },
    },
    output: OUT({
      structured: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              ok: { type: 'boolean' },
              summary: { type: 'string' },
              evidence: { type: 'array', items: { type: 'string' } },
            },
          },
          { type: 'null' },
        ],
      },
    }),
    execute: wrap('computer_task', (args, cfg2, exec) => runComputerTask(ctx, args, cfg2, exec)),
  },
  ]
}

