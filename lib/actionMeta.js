/**
 * actionMeta.js —— 动作语义隐藏元数据的共享 symbol（无依赖，避免 receipt/cua/trajectory 循环）。
 * 形状见 receipt.js 的 ACTION_META 注释；symbol 会被 JSON/严格输出 schema 忽略。
 */
export const ACTION_META = Symbol.for('dsh.cua.actionMeta')
