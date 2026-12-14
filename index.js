/**
 * dsh-saved-answers（收藏板）Host 半区。
 *
 * 职责：
 *  - 收藏库 JSON 存取（目录由用户指定，默认未设置时拒绝写入）
 *  - 每条收藏落盘：选中文字 + 当时的提问 + 会话标题 + 工作区名 + 时间
 *  - Markdown 三级导出（全部 / 按工作区 / 按会话标题）
 *  - 与 Client 半区通信：同源 HTTP 路由（刻意避开 /api 前缀——
 *    那一整段被 dsh-client-connection 的 cookie 校验与 RPC 分发独占，
 *    未注册的 /api/* 一律 404）
 *
 * 写入纪律（学 dsh-favorites / dsh-quote-bookmarks）：
 *  - 所有变更走串行队列；JSON 先写 .tmp 再 rename 原子替换。
 *  - 每个 handler 先过 connection.requestRejection 围栏。
 */
import { promises as fs } from 'node:fs'
// HMR probe 2026-12-14 20:35
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import * as store from './lib/store.js'

export const name = 'dsh-saved-answers'

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const CONFIG_DIR = path.join(DSH_HOME, 'storages', 'dsh-saved-answers')
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json')
const API_PREFIX = '/dsh-saved-answers'
const BODY_LIMIT = 1024 * 1024
const MAX_TEXT = 20000
const MAX_QUESTION = 2000

/** 解析一个宿主服务，容忍 getter 或属性两种暴露方式。 */
function serviceOf(ctx, name) {
  try {
    if (ctx !== null && ctx !== undefined && typeof ctx.get === 'function') {
      const value = ctx.get(name)
      if (value !== undefined && value !== null) return value
    }
  } catch {
    // 落到属性形式。
  }
  try {
    const value = ctx === null || ctx === undefined ? undefined : ctx[name]
    return value === undefined ? null : value
  } catch {
    return null
  }
}

async function readConfig() {
  try {
    const parsed = JSON.parse(await fs.readFile(CONFIG_FILE, 'utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    return null
  }
}

async function writeConfig(cfg) {
  await fs.mkdir(CONFIG_DIR, { recursive: true })
  const tmp = CONFIG_FILE + '.tmp'
  await fs.writeFile(tmp, JSON.stringify(cfg, null, 2), 'utf8')
  await fs.rename(tmp, CONFIG_FILE)
}

/** 用户指定的数据目录；未设置返回 null。 */
async function dataDir() {
  const cfg = await readConfig()
  const dir = cfg && typeof cfg.dir === 'string' && cfg.dir.trim() !== '' ? cfg.dir.trim() : null
  if (dir === null) return null
  await store.ensureDataDir(dir)
  return dir
}

/** 一条消息事件的纯文本（user/message 与 assistant/message 共用块结构）。 */
function messageTextOf(event) {
  const content = event?.type === 'user/message' ? event.data?.content : event.data?.message?.content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
      parts.push(block.text.trim())
    }
  }
  return parts.join(' ')
}

/**
 * 从会话事件流里找「选中文字所属那一轮」的用户提问。
 * 找不到所属消息时退化为取最近一条用户消息（best-effort）。
 */
function findPromptFor(events, quote) {
  if (!Array.isArray(events) || quote === '') return ''
  let hitIndex = -1
  for (let i = 0; i < events.length; i += 1) {
    const e = events[i]
    if (e?.type !== 'assistant/message') continue
    const text = messageTextOf(e)
    if (text === '') continue
    if (text.includes(quote) || quote.includes(text)) {
      hitIndex = i
      break
    }
  }
  if (hitIndex === -1) hitIndex = events.length
  for (let i = hitIndex - 1; i >= 0; i -= 1) {
    const e = events[i]
    if (e?.type !== 'user/message') continue
    const sourceKind = e.data?.source?.kind
    // 注入的上下文（系统提示、记忆等）不算用户提问。
    if (typeof sourceKind === 'string' && sourceKind !== '' && sourceKind !== 'user') continue
    const text = messageTextOf(e)
    if (text !== '') return text.slice(0, MAX_QUESTION)
  }
  return ''
}

/** 会话标题与工作区名（先客户端传值兜底，再宿主服务补齐）。 */
async function resolveSessionMeta(ctx, sessionId, quote, payload = {}) {
  let sessionTitle = typeof payload.sessionTitle === 'string' ? payload.sessionTitle.trim() : ''
  let workspaceTitle = typeof payload.workspaceTitle === 'string' ? payload.workspaceTitle.trim() : ''
  let question = typeof payload.question === 'string' ? payload.question.trim() : ''
  let events = null
  try {
    const agents = serviceOf(ctx, 'agents')
    const handle = agents !== null && typeof agents.get === 'function' ? agents.get(sessionId) : null
    const session = handle?.session
    if (session) {
      events = typeof session.snapshotEvents === 'function' ? session.snapshotEvents() : null
      if (typeof session.header?.title === 'string' && session.header.title.trim() !== '') {
        sessionTitle = session.header.title.trim()
      }
    }
  } catch {
    // 拿不到会话句柄就保持客户端传值。
  }
  try {
    const titleService = serviceOf(ctx, 'sessionTitle')
    const sessions = serviceOf(ctx, 'sessions')
    const session = sessions !== null && typeof sessions.get === 'function' ? sessions.get(sessionId) : null
    if (session && titleService !== null && typeof titleService.get === 'function') {
      const snap = titleService.get(session)
      if (snap && typeof snap.title === 'string' && snap.title.trim() !== '') {
        sessionTitle = snap.title.trim()
      }
    }
  } catch {
    // 拿不到标题服务就继续用其他路径。
  }
  try {
    const sessionQuery = serviceOf(ctx, 'sessionQuery')
    const snap =
      sessionQuery !== null && typeof sessionQuery.readTitleSnapshot === 'function'
        ? await sessionQuery.readTitleSnapshot(sessionId)
        : null
    if (snap && typeof snap.title === 'string' && snap.title.trim() !== '') {
      sessionTitle = snap.title.trim()
    }
  } catch {
    // 同上。
  }
  if (Array.isArray(events)) {
    const q = findPromptFor(events, quote)
    if (q !== '') question = q
  }
  try {
    const registry = serviceOf(ctx, 'workspaceRegistry')
    const list = registry !== null && typeof registry.list === 'function' ? await registry.list() : null
    if (Array.isArray(list)) {
      for (const w of list) {
        if (w && Array.isArray(w.sessionIds) && w.sessionIds.includes(sessionId)) {
          if (typeof w.title === 'string' && w.title.trim() !== '') workspaceTitle = w.title.trim()
          break
        }
      }
    }
  } catch {
    // 同上。
  }
  return {
    sessionTitle,
    workspaceTitle,
    question: String(question).slice(0, MAX_QUESTION),
  }
}

/**
 * 补全旧收藏缺失的会话标题 / 工作区名。
 * 只补缺失项，并回写到收藏库，避免每次加载都反复查。
 */
async function hydrateItems(ctx, dir, items) {
  let changed = false
  const cache = new Map()
  const next = []
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      next.push(item)
      continue
    }
    const sid = typeof item.sessionId === 'string' ? item.sessionId : ''
    const hasSession = typeof item.sessionTitle === 'string' && item.sessionTitle.trim() !== ''
    const hasWorkspace = typeof item.workspaceTitle === 'string' && item.workspaceTitle.trim() !== ''
    if (!sid || (hasSession && hasWorkspace)) {
      next.push(item)
      continue
    }
    let meta = cache.get(sid)
    if (!meta) {
      meta = await resolveSessionMeta(ctx, sid, item.text || '', {
        sessionTitle: item.sessionTitle || '',
        workspaceTitle: item.workspaceTitle || item.workspace || '',
        question: item.question || '',
      })
      cache.set(sid, meta)
    }
    const sessionTitle = hasSession ? item.sessionTitle : meta.sessionTitle
    const workspaceTitle = hasWorkspace ? item.workspaceTitle : item.workspace || meta.workspaceTitle
    if (sessionTitle !== item.sessionTitle || workspaceTitle !== item.workspaceTitle) {
      changed = true
      next.push({ ...item, sessionTitle, workspaceTitle })
    } else {
      next.push(item)
    }
  }
  if (changed) {
    await store.saveLibrary(dir, next)
  }
  return next
}

/** 读一个 JSON 请求体，带硬上限。 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const fail = (error) => {
      if (settled) return
      settled = true
      reject(error)
      if (typeof req.destroy === 'function') req.destroy()
    }
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > BODY_LIMIT) {
        fail(Object.assign(new Error('request body is too large'), { status: 413, code: 'too-large' }))
        return
      }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    })
    req.on('end', () => {
      if (settled) return
      settled = true
      const text = Buffer.concat(chunks).toString('utf8')
      if (text.trim() === '') {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(text)
        resolve(parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {})
      } catch {
        reject(Object.assign(new Error('invalid JSON body'), { status: 400, code: 'bad-json' }))
      }
    })
    req.on('error', () => {
      if (settled) return
      settled = true
      reject(Object.assign(new Error('the request body could not be read'), { status: 400, code: 'bad-request' }))
    })
  })
}

function writeJson(res, status, body) {
  try {
    const text = JSON.stringify(body)
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    res.end(text)
  } catch {
    // 连接已离开。
  }
}

function methodOf(req) {
  try {
    return new URL(req.url ?? '/', 'http://dsh.internal').pathname.slice(API_PREFIX.length + 1)
  } catch {
    return ''
  }
}

async function handleRequest(ctx, req, res, mutate) {
  const connection = serviceOf(ctx, 'connection')
  if (connection !== null && typeof connection.requestRejection === 'function') {
    let rejection
    try {
      rejection = connection.requestRejection(req)
    } catch {
      rejection = true
    }
    if (rejection !== undefined && rejection !== null) {
      writeJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'forbidden' } })
      return
    }
  }
  if (req.method !== 'POST') {
    writeJson(res, 405, { ok: false, error: { code: 'method-error', message: 'POST only' } })
    return
  }
  const method = methodOf(req)
  try {
    const payload = await readJsonBody(req)

    if (method === 'state') {
      const dir = await dataDir()
      const items =
        dir === null
          ? []
          : await mutate(async () => {
              const library = await store.loadLibrary(dir)
              return hydrateItems(ctx, dir, library)
            })
      writeJson(res, 200, { ok: true, dir, items })
      return
    }

    if (method === 'set-dir') {
      const dir = typeof payload.dir === 'string' ? payload.dir.trim() : ''
      if (dir === '') {
        writeJson(res, 400, { ok: false, error: { code: 'bad-dir', message: 'directory is required' } })
        return
      }
      await store.ensureDataDir(dir)
      await mutate(() => writeConfig({ dir }))
      writeJson(res, 200, { ok: true, dir })
      return
    }

    if (method === 'add') {
      const dir = await dataDir()
      if (dir === null) {
        writeJson(res, 409, { ok: false, error: { code: 'no-dir', message: 'data directory not set' } })
        return
      }
      const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : ''
      const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, MAX_TEXT) : ''
      if (sessionId === '' || text === '') {
        writeJson(res, 400, { ok: false, error: { code: 'bad-entry', message: 'sessionId and text are required' } })
        return
      }
      const meta = await resolveSessionMeta(ctx, sessionId, text, payload)
      const entry = {
        id: 'fav_' + Date.now().toString(36) + '_' + randomUUID().slice(0, 8),
        text,
        at: Date.now(),
        sessionId,
        question: meta.question,
        sessionTitle: meta.sessionTitle,
        workspaceTitle: meta.workspaceTitle,
      }
      const result = await mutate(async () => {
        const library = await store.loadLibrary(dir)
        const next = store.addEntry(library, entry)
        if (!next.duplicate) await store.saveLibrary(dir, next.library)
        return next
      })
      writeJson(res, 200, { ok: true, entry: result.entry, duplicate: result.duplicate })
      return
    }

    if (method === 'remove') {
      const dir = await dataDir()
      if (dir === null) {
        writeJson(res, 409, { ok: false, error: { code: 'no-dir', message: 'data directory not set' } })
        return
      }
      const id = typeof payload.id === 'string' ? payload.id : ''
      if (id === '') {
        writeJson(res, 400, { ok: false, error: { code: 'bad-id', message: 'id is required' } })
        return
      }
      const result = await mutate(async () => {
        const library = await store.loadLibrary(dir)
        const next = store.removeEntry(library, id)
        if (next.removed) await store.saveLibrary(dir, next.library)
        return next
      })
      writeJson(res, 200, { ok: true, removed: result.removed })
      return
    }

    if (method === 'export') {
      const dir = await dataDir()
      if (dir === null) {
        writeJson(res, 409, { ok: false, error: { code: 'no-dir', message: 'data directory not set' } })
        return
      }
      const level = payload.level === 'workspace' ? 'workspace' : payload.level === 'session' ? 'session' : 'all'
      const scope =
        level === 'workspace'
          ? { level, workspace: String(payload.workspace ?? '') }
          : level === 'session'
            ? { level, sessionId: String(payload.sessionId ?? '') }
            : { level: 'all' }
      const files = await mutate(async () => {
        const library = await store.loadLibrary(dir)
        const hydrated = await hydrateItems(ctx, dir, library)
        return store.generateMarkdown(hydrated, scope)
      })
      const targetDir = path.join(dir, 'exports')
      const written = await store.writeExports(targetDir, files)
      writeJson(res, 200, { ok: true, files: written })
      return
    }

    writeJson(res, 404, { ok: false, error: { code: 'not-found', message: 'unknown API method' } })
  } catch (error) {
    const status = typeof error?.status === 'number' ? error.status : 500
    const message = error instanceof Error ? error.message : String(error)
    writeJson(res, status, { ok: false, error: { code: error?.code ?? 'error', message } })
  }
}

/**
 * 宿主半区唯一的 effect：一条同源前缀路由，随插件卸载。
 * webServer 可能晚于本插件挂载，所以用 ctx.inject 等它。
 */
export function apply(ctx) {
  if (ctx === null || ctx === undefined || typeof ctx.effect !== 'function') return
  // 写队列：把一切文件变更串行化（学 dsh-favorites）。
  let queue = Promise.resolve()
  const mutate = (task) => {
    const next = queue.then(task, task)
    queue = next.catch(() => {})
    return next
  }
  let installed = false
  const install = (hostCtx) => {
    if (installed) return
    const webServer = serviceOf(hostCtx, 'webServer')
    if (webServer === null || webServer === undefined || typeof webServer.register !== 'function') return
    hostCtx.effect(() => {
      let disposeRoute = () => {}
      try {
        disposeRoute = webServer.register({
          kind: 'prefix',
          path: API_PREFIX,
          handler: (req, res) => {
            void handleRequest(hostCtx, req, res, mutate)
          },
        })
      } catch (error) {
        console.warn('[dsh-saved-answers] route registration failed:', error)
        return () => {}
      }
      installed = true
      return () => {
        try {
          if (typeof disposeRoute === 'function') disposeRoute()
        } catch {
          // 宿主已在拆路由。
        }
      }
    }, 'dsh-saved-answers: library API')
  }
  if (typeof ctx.inject === 'function' && typeof ctx.get === 'function') {
    try {
      ctx.inject(['webServer'], install)
      return
    } catch {
      // 落到直接查找。
    }
  }
  install(ctx)
}
