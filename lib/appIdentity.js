/**
 * appIdentity.js —— 应用名单“是否需要稳定身份（bundleId/launchPath）”的单一判定出口。
 *
 * 供两处共用，避免规则漂移：
 *  - lib/observe.js：仅当名单含 aumid:/path:/可执行路径时才触发 list_apps 身份补全；
 *  - lib/ptc/tool-core.js：PTC 解析快路径仅在名单不需要身份（且窗口行有 app_name）时
 *    使用 list_windows-only，否则回退 loadAppAndWindows 保留策略匹配语义。
 *
 * 纯函数、无 I/O、无状态；叶子模块。
 */

/** 名单项是否为需要 bundleId/launchPath 的身份形状（aumid:、path:、含分隔符或 .exe）。 */
export function identityEntryNeeded(entry) {
  const s = String(entry || '').trim()
  return /^(aumid|path):/i.test(s) || /[\\/]/.test(s) || /\.exe$/i.test(s)
}

/** 三份应用名单（allowedApps / autonomy.blockedApps / autonomy.sensitiveApps）。 */
export function appIdentityLists(cfg) {
  return [cfg?.allowedApps, cfg?.autonomy?.blockedApps, cfg?.autonomy?.sensitiveApps]
}

/** 是否有任何名单项需要稳定身份（bundleId/launchPath）。 */
export function identityListsNeed(cfg) {
  return appIdentityLists(cfg).some((list) => Array.isArray(list) && list.some(identityEntryNeeded))
}

/** PTC 侧历史命名别名（语义与 identityListsNeed 完全一致）。 */
export function policyNeedsIdentity(cfg) {
  return identityListsNeed(cfg)
}

/** 是否配置了任意应用名单（即使只是普通名称，也可能需要真实 app_name 做匹配）。 */
export function policyUsesAppLists(cfg) {
  return appIdentityLists(cfg).some((list) => Array.isArray(list) && list.length > 0)
}
