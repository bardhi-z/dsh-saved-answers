// Host 半数据层：收藏库 JSON 存取与 Markdown 生成（纯 Node 模块，不依赖 ctx）
import { promises as fs } from 'node:fs'
import path from 'node:path'

export const LIBRARY_FILE = 'saved-answers-library.json'
const UNTITLED_WORKSPACE = '未命名工作区'
const UNTITLED_SESSION = '未命名会话'

/** 把任意字符串清洗成可用作文件名的片段（单个片段最多 40 字，避免路径过长） */
export function sanitizeFilename(name, maxLength = 40) {
  const cleaned = String(name ?? '')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
  const clipped = cleaned.slice(0, maxLength).replace(/[. ]+$/g, '')
  return clipped || 'untitled'
}

/** 确保数据目录存在 */
export async function ensureDataDir(dir) {
  await fs.mkdir(dir, { recursive: true })
}

/** 读取收藏库；文件不存在时返回空数组 */
export async function loadLibrary(dir) {
  try {
    const raw = await fs.readFile(path.join(dir, LIBRARY_FILE), 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    if (err && err.code === 'ENOENT') return []
    throw err
  }
}

/** 原子写入：先写临时文件再改名，避免写一半损坏 */
export async function saveLibrary(dir, lib) {
  await ensureDataDir(dir)
  const target = path.join(dir, LIBRARY_FILE)
  const tmp = target + '.tmp'
  await fs.writeFile(tmp, JSON.stringify(lib, null, 2), 'utf8')
  await fs.rename(tmp, target)
}

/**
 * 追加一条收藏。
 * 重复判定：同 sessionId 且选中文字完全一致。
 * 返回 { entry, duplicate, library }
 */
export function addEntry(library, entry) {
  const duplicate = library.some(
    (e) => e.sessionId === entry.sessionId && e.text === entry.text,
  )
  if (duplicate) return { entry, duplicate, library }
  const next = [...library, entry]
  return { entry, duplicate: false, library: next }
}

/** 删除一条收藏，返回新数组与是否真的删掉了 */
export function removeEntry(library, id) {
  const next = library.filter((e) => e.id !== id)
  return { library: next, removed: next.length !== library.length }
}

function pad(n) {
  return String(n).padStart(2, '0')
}

/** 时间戳 → 20261214-2255（文件名用：年月日时分） */
export function fileStamp(ts = Date.now()) {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

/** 时间戳 → 2026-12-14 19:30 */
export function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function groupBy(library) {
  const byWorkspace = new Map()
  for (const e of library) {
    const ws = e.workspaceTitle || e.workspace || UNTITLED_WORKSPACE
    if (!byWorkspace.has(ws)) byWorkspace.set(ws, new Map())
    const bySession = byWorkspace.get(ws)
    if (!bySession.has(e.sessionId)) bySession.set(e.sessionId, [])
    bySession.get(e.sessionId).push(e)
  }
  return byWorkspace
}

/** 组内按收藏时间倒序排列（最新收藏的在最上面） */
function sortEntries(list) {
  return [...list].sort((a, b) => (b.at || 0) - (a.at || 0))
}

function renderEntries(entries) {
  return entries
    .map((e) => {
      const lines = []
      lines.push(`#### ${formatTime(e.at)}`)
      lines.push('')
      lines.push('> ' + String(e.text).split('\n').join('\n> '))
      lines.push('')
      if (e.question) {
        lines.push(`**当时提问：** ${String(e.question).split('\n').join(' ')}`)
        lines.push('')
      }
      lines.push('---')
      lines.push('')
      return lines.join('\n')
    })
    .join('\n')
}

function renderWorkspace(wsName, bySession) {
  const lines = []
  lines.push(`## ${wsName}`)
  lines.push('')
  const sessions = [...bySession.entries()]
    .map(([sessionId, entries]) => {
      const sorted = sortEntries(entries)
      return { sessionId, title: sorted[0]?.sessionTitle || entries[0]?.sessionTitle || UNTITLED_SESSION, entries: sorted }
    })
    .sort((a, b) => (b.entries[0]?.at || 0) - (a.entries[0]?.at || 0))
  for (const { title, entries } of sessions) {
    lines.push(`### ${title}`)
    lines.push('')
    lines.push(renderEntries(entries))
  }
  return lines.join('\n')
}

/**
 * 生成 Markdown 导出。
 * @param {object} library 收藏数组
 * @param {object} scope  { level: 'all' } | { level: 'workspace', workspace } | { level: 'session', sessionId }
 * @returns {Array<{name: string, content: string}>} 一个或多个文件的 {文件名, 内容}
 */
export function generateMarkdown(library, scope = { level: 'all' }) {
  const stamp = fileStamp(Date.now())
  const filtered = library.filter((e) => {
    if (scope.level === 'workspace') return (e.workspaceTitle || e.workspace) === scope.workspace
    if (scope.level === 'session') return e.sessionId === scope.sessionId
    return true
  })
  const header = [
    '# 收藏板导出',
    '',
    `> 导出时间：${formatTime(Date.now())} · 共 ${filtered.length} 条`,
    '',
    '---',
    '',
  ].join('\n')

  if (scope.level === 'session') {
    const first = filtered[0]
    const wsTitle =
      first?.workspaceTitle || first?.workspace || scope.workspaceTitle || scope.workspace || UNTITLED_WORKSPACE
    const title = first?.sessionTitle || scope.sessionTitle || UNTITLED_SESSION
    const name = `saved-answers-${sanitizeFilename(wsTitle)}-${sanitizeFilename(title)}-${stamp}.md`
    const body = first
      ? renderWorkspace(wsTitle, new Map([[scope.sessionId, filtered]]))
      : '（没有收藏内容）'
    return [{ name, content: header + body }]
  }

  if (scope.level === 'workspace') {
    const wsTitle = scope.workspace || UNTITLED_WORKSPACE
    const name = `saved-answers-${sanitizeFilename(wsTitle)}-${stamp}.md`
    const byWorkspace = groupBy(filtered)
    const bySession = byWorkspace.get(scope.workspace) ?? new Map()
    const body = filtered.length
      ? renderWorkspace(scope.workspace, bySession)
      : '（没有收藏内容）'
    return [{ name, content: header + body }]
  }

  const name = `saved-answers-全局-${stamp}.md`
  const byWorkspace = groupBy(filtered)
  const body =
    filtered.length === 0
      ? '（没有收藏内容）'
      : [...byWorkspace.entries()]
          .map(([ws, bySession]) => {
            const latestAt = [...bySession.values()].reduce(
              (max, entries) => entries.reduce((m, e) => Math.max(m, e.at || 0), max),
              0,
            )
            return { ws, bySession, latestAt }
          })
          .sort((a, b) => b.latestAt - a.latestAt)
          .map(({ ws, bySession }) => renderWorkspace(ws, bySession))
          .join('\n')
  return [{ name, content: header + body }]
}

/** 把导出结果写到目标目录，返回写出的绝对路径列表 */
export async function writeExports(targetDir, files) {
  await ensureDataDir(targetDir)
  const written = []
  for (const f of files) {
    const target = path.join(targetDir, f.name)
    await fs.writeFile(target, f.content, 'utf8')
    written.push(target)
  }
  return written
}
