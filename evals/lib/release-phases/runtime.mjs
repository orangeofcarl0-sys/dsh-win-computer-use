export const name = 'runtime'

export async function run(ctx) {
  const result = await ctx.runVerifyRuntime({
    window: ctx.window,
    plugin: ctx.plugin,
    services: ctx.services,
    registered: ctx.registered,
    ctx: ctx.pluginCtx,
    cuaCall: ctx.cuaCall,
    log: (...args) => ctx.log(...args),
    onCheck: (row) => ctx.check(row.name, row.ok, row.detail),
  })
  return { phase: name, ok: result.ok && !result.env, env: Boolean(result.env), error: result.error || '' }
}
