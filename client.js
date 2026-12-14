/**
 * dsh-saved-answers（收藏板）Client 半区。
 *
 * 依赖注入表：['slots', 'locale', 'sessions', 'uiConversation']
 *  - slots：两段式选中胶囊 + 右侧栏标签页
 *  - locale：双语文案（收藏板 / Saved answers）
 *  - sessions：收藏时兜底拿会话摘要
 *  - uiConversation：选中胶囊准入（interactions.register + request.open）
 *
 * 与 Host 半区的通信：同源 fetch POST '/dsh-saved-answers/<method>'。
 * 数据目录由用户指定：Host 半区把 {dir} 持久化到
 * ~/.dsh/storages/dsh-saved-answers/config.json（学 dsh-quote-bookmarks 的做法）。
 * 第一次收藏前，必须先在面板里点「选择文件夹」。
 */
window.__ModuleLoader__.load({
  id: 'dsh-saved-answers',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement || React.h
    const { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } = React
    try { console.log('[dsh-saved-answers] client module loaded v0.1.14') } catch {}

    // ---------- 模块级 ctx 引用（apply 时填充，供胶囊组件与面板用） ----------
    let ctx = null
    let sidebarRightService = null
    let t = (key) => key

    // ---------- 文案 ----------
    const T = {
      zh: {
        'tab.title': '收藏板',
        'tab.tooltip': '划选收藏：把回复里的好东西攒下来',
        'tab.ready': '收藏板',
        'entry.tooltip': '收藏',
        'list.title': '收藏板',
        'list.needDir': '先去设置里选收藏库位置',
        'list.needDirHint': '右下角「设置 → 收藏板」里选一个文件夹，数据就存在你自己选定的地方，换电脑也不丢',
        'list.chooseDir': '选择文件夹',
        'list.pickAgain': '换文件夹',
        'list.dirLabel': '收藏库位置',
        'list.exportAll': '全部导出',
        'list.exportWorkspace': '导出此工作区',
        'list.exportSession': '导出此会话',
        'list.exportDone': '导出完成，文件在收藏库的 exports 文件夹里',
        'list.searchPlaceholder': '搜索收藏的内容…',
        'list.scopeWorkspace': '当前工作区：',
        'list.scopeAll': '全部工作区',
        'list.scopeOnly': '仅显示当前工作区的收藏',
        'list.dateLabel': '日期',
        'list.dateClear': '清除',
        'list.filterEmpty': '没有符合条件的收藏',
        'list.empty': '还没有收藏',
        'list.emptyHint': '在回复里划选一段话，点浮出的 🔖 收藏',
        'list.needDirEmpty': '还没选收藏库位置',
        'list.questionLabel': '当时的提问',
        'list.noQuestion': '没找到当时的提问',
        'list.copy': '复制',
        'list.copied': '已复制',
        'list.delete': '删除',
        'list.deleted': '已删除',
        'list.confirmDelete': '再点一次确认删除',
        'list.unknown': '未知',
        'list.untitledSession': '未命名会话',
        'save': '收藏',
        'saved': '已收藏',
        'duplicated': '这段收藏过啦',
        'fail': '收藏失败：',
        'picked': '收藏库已就位',
        'dirFail': '选目录失败：',
        'loadedFail': '收藏板加载失败：',
        'entry.group': '入口位置',
        'entry.tab': '对话上方「收藏板」页签',
        'entry.footer': '左下角快捷按钮',
        'entry.hint': '改动立即生效',
        'tab.guideDesc': '划选回复里的好内容，收藏都在这里',
        'settings.nav': '收藏板',
        'settings.title': '收藏板',
        'settings.dirTitle': '收藏库位置',
        'settings.dirEmpty': '还没选收藏库位置',
        'settings.entryTitle': '入口位置',
        'settings.entryDesc': '改动立即生效',
      },
      en: {
        'tab.title': 'Saved answers',
        'tab.tooltip': 'Select text in replies and save it here',
        'tab.ready': 'Saved answers',
        'entry.tooltip': 'Save',
        'list.title': 'Saved answers',
        'list.needDir': 'Pick a saved answers library folder in Settings first',
        'list.needDirHint': 'Open Settings → Saved answers to choose a folder; saved answers stay in the folder you pick',
        'list.chooseDir': 'Choose folder',
        'list.pickAgain': 'Change folder',
        'list.dirLabel': 'Saved answers library',
        'list.exportAll': 'Export all',
        'list.exportWorkspace': 'Export workspace',
        'list.exportSession': 'Export session',
        'list.exportDone': 'Exported into the exports folder of your saved answers library',
        'list.searchPlaceholder': 'Search saved answers…',
        'list.scopeWorkspace': 'Current workspace: ',
        'list.scopeAll': 'All workspaces',
        'list.scopeOnly': 'Showing saved answers in the current workspace only',
        'list.dateLabel': 'Date',
        'list.dateClear': 'Clear',
        'list.filterEmpty': 'No matching saved answers',
        'list.empty': 'Nothing saved yet',
        'list.emptyHint': 'Select text in a reply and hit 🔖 Save',
        'list.needDirEmpty': 'No saved answers library folder yet',
        'list.questionLabel': 'Question asked',
        'list.noQuestion': 'Question not found',
        'list.copy': 'Copy',
        'list.copied': 'Copied',
        'list.delete': 'Delete',
        'list.deleted': 'Deleted',
        'list.confirmDelete': 'Click again to confirm',
        'list.unknown': 'Unknown',
        'list.untitledSession': 'Untitled session',
        'save': 'Save',
        'saved': 'Saved',
        'duplicated': 'This text is already saved',
        'fail': 'Failed to save: ',
        'picked': 'Saved answers library ready',
        'dirFail': 'Failed to pick folder: ',
        'loadedFail': 'Failed to load saved answers: ',
        'entry.group': 'Entry points',
        'entry.tab': '“Saved answers” tab at the top of conversations',
        'entry.footer': 'Quick button in the left sidebar footer',
        'entry.hint': 'Changes apply immediately',
        'tab.guideDesc': 'Everything you save from replies',
        'settings.nav': 'Saved answers',
        'settings.title': 'Saved answers',
        'settings.dirTitle': 'Saved answers library',
        'settings.dirEmpty': 'No saved answers library folder yet',
        'settings.entryTitle': 'Entry points',
        'settings.entryDesc': 'Changes apply immediately',
      },
    }

    const pickLang = () => {
      const found = (typeof navigator !== 'undefined' && navigator.language) || ''
      return found.toLowerCase().startsWith('zh') ? 'zh' : 'en'
    }

    const makeT = (lang) => {
      const table = T[lang] || T.en
      return (key) => table[key] || T.en[key] || key
    }

    // ---------- 迷你事件总线（保存→面板刷新） ----------
    let notified = false
    const listeners = new Set()
    const subscribe = (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
    const notifyChanged = () => {
      if (notified) return
      notified = true
      setTimeout(() => {
        notified = false
        for (const fn of listeners) {
          try {
            fn()
          } catch {
            // 订阅者自己的问题。
          }
        }
      }, 0)
    }

    // ---------- Host 半区 API ----------
    async function api(method, body) {
      const res = await fetch('/dsh-saved-answers/' + method, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body === undefined ? {} : body),
      })
      const text = await res.text()
      let data
      try {
        data = text === '' ? {} : JSON.parse(text)
      } catch {
        data = {}
      }
      if (res.status === 409 && data && data.error && data.error.code === 'no-dir') {
        const err = new Error(data.error.message || 'no-dir')
        err.code = 'no-dir'
        throw err
      }
      if (!res.ok) {
        const message = data && data.error ? data.error.message : 'request failed'
        throw new Error(message)
      }
      return data
    }

    // ---------- toast ----------
    function showToast(message, kind) {
      const node = document.createElement('div')
      node.className = 'dsh-sa-toast' + (kind === 'error' ? ' dsh-sa-toast-error' : '')
      node.textContent = message
      document.body.appendChild(node)
      window.setTimeout(() => {
        try {
          node.classList.add('dsh-sa-toast-leave')
        } catch {
          // 忽略样式异常。
        }
        window.setTimeout(() => {
          try {
            if (node.parentNode) node.parentNode.removeChild(node)
          } catch {
            // 已被移走。
          }
        }, 260)
      }, 1800)
    }

    // ---------- 胶囊按钮：selection-actions surface ----------
    function SaveSurface(props) {
      const { readText, clearSelection, dismiss } = props || {}
      const [busy, setBusy] = useState(false)
      const btnRef = useRef(null)

      // 收藏胶囊定位在选区下方；官方「引用文本」固定在选区上方。
      useLayoutEffect(() => {
        const btn = btnRef.current
        if (!btn) return
        let frame = 0
        const compute = () => {
          try {
            const surface = btn.closest ? btn.closest('[data-text-interaction-surface]') : null
            const selection = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null
            if (!surface || !selection || selection.rangeCount === 0) {
              btn.style.visibility = 'hidden'
              return
            }
            const range = selection.getRangeAt(0)
            const selRect = range.getBoundingClientRect()
            if (!selRect || (selRect.width === 0 && selRect.height === 0)) {
              btn.style.visibility = 'hidden'
              return
            }
            const surfaceRect = surface.getBoundingClientRect()
            const root = surface.parentElement
            const rootRect = root ? root.getBoundingClientRect() : null
            const viewW = window.innerWidth || 0
            const viewH = window.innerHeight || 0
            const box = btn.getBoundingClientRect()
            const w = btn.offsetWidth || box.width || 72
            const h = btn.offsetHeight || box.height || 28
            const gap = 8
            let left = selRect.left + selRect.width / 2 - w / 2
            let top = selRect.bottom + gap
            let minLeft = 4
            let maxRight = viewW - 4
            if (rootRect) {
              minLeft = Math.max(minLeft, rootRect.left)
              maxRight = Math.min(maxRight, rootRect.right)
            }
            let maxBottom = viewH - 4
            try {
              const composer = document.querySelector('[data-composer-seat]')
              if (composer) {
                const composerRect = composer.getBoundingClientRect()
                if (composerRect.height > 0) maxBottom = Math.min(maxBottom, composerRect.top - 4)
              }
            } catch {
              // 没有 composer 就不限制底边。
            }
            left = Math.max(minLeft, Math.min(left, maxRight - w))
            top = Math.max(0, Math.min(top, maxBottom - h))
            const scaleX = surface.offsetWidth === 0 ? 1 : surfaceRect.width / surface.offsetWidth
            const scaleY = surface.offsetHeight === 0 ? 1 : surfaceRect.height / surface.offsetHeight
            btn.style.position = 'absolute'
            btn.style.left = (left - surfaceRect.left) / scaleX + 'px'
            btn.style.top = (top - surfaceRect.top) / scaleY + 'px'
            btn.style.visibility = 'visible'
          } catch (error) {
            try { console.error('[dsh-saved-answers] pill position failed:', error) } catch {}
          }
        }
        compute()
        frame = window.requestAnimationFrame(() => { frame = 0; compute() })
        const schedule = () => {
          if (frame) return
          frame = window.requestAnimationFrame(() => { frame = 0; compute() })
        }
        document.addEventListener('scroll', schedule, true)
        window.addEventListener('resize', schedule)
        return () => {
          if (frame) window.cancelAnimationFrame(frame)
          document.removeEventListener('scroll', schedule, true)
          window.removeEventListener('resize', schedule)
        }
      }, [readText])

      const save = useCallback(() => {
        const text = typeof readText === 'function' ? readText() : ''
        if (!text || typeof text !== 'string' || text.trim() === '') return
        setBusy(true)
        saveSelection(text, props)
          .then(() => {
            if (typeof clearSelection === 'function') clearSelection()
            if (typeof dismiss === 'function') dismiss()
          })
          .catch(() => {
            // toast 已在 saveSelection 内处理。
          })
          .finally(() => setBusy(false))
      }, [readText, clearSelection, dismiss, props])

      return h(
        'button',
        {
          ref: btnRef,
          className: 'dsh-sa-pill',
          type: 'button',
          title: t('entry.tooltip'),
          disabled: busy,
          onPointerDown: (event) => event.preventDefault(),
          onClick: save,
        },
        '🔖 ' + t('save'),
      )
    }

    async function saveSelection(text, props) {
      try {
        if (!text || text.trim() === '') return
        const sessionId = props && typeof props.sessionId === 'string' ? props.sessionId : ''
        const meta = await lookupLocalMeta(props)
        const data = await api('add', {
          sessionId,
          text,
          sessionTitle: meta.sessionTitle,
          workspaceTitle: meta.workspaceTitle,
        })
        if (data && data.duplicate) {
          showToast(t('duplicated'))
        } else {
          showToast(t('saved'))
        }
        notifyChanged()
      } catch (error) {
        if (error && error.code === 'no-dir') {
          showToast(t('list.needDir'), 'error')
        } else {
          showToast(t('fail') + (error && error.message ? error.message : String(error)), 'error')
        }
        throw error
      }
    }

    async function lookupLocalMeta(props) {
      let sessionTitle = ''
      let workspaceTitle = ''
      try {
        if (ctx && ctx.get) {
          const sessions = ctx.get('sessions')
          const binding = sessions && typeof sessions.binding === 'function' ? sessions.binding() : null
          if (binding && binding.session && typeof binding.session.title === 'string') {
            sessionTitle = binding.session.title
          }
          const workspaces = ctx.get('workspaces')
          if (workspaces && typeof workspaces.list === 'function') {
            const list = await workspaces.list()
            if (Array.isArray(list)) {
              const sid = props && typeof props.sessionId === 'string' ? props.sessionId : ''
              const hit = list.find((w) => w && Array.isArray(w.sessionIds) && w.sessionIds.includes(sid))
              if (hit && typeof hit.title === 'string') workspaceTitle = hit.title
            }
          }
        }
      } catch {
        // 拿不到就靠 Host 兜底。
      }
      return { sessionTitle, workspaceTitle }
    }

    // ---------- 入口偏好（localStorage，界面即时生效） ----------
    const TAB_KIND = 'dsh-saved-answers-tab'
    const TAB_ID = 'dsh-saved-answers'
    const PREFS_KEY = 'dsh-saved-answers.prefs'
    const PREFS_EVENT = 'dsh-sa-prefs-changed'

    function readPrefs() {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PREFS_KEY) : null
        const parsed = raw ? JSON.parse(raw) : {}
        return { tabEntry: parsed.tabEntry !== false, footerEntry: parsed.footerEntry !== false }
      } catch {
        return { tabEntry: true, footerEntry: true }
      }
    }

    function writePrefs(patch) {
      try {
        const next = { ...readPrefs(), ...patch }
        localStorage.setItem(PREFS_KEY, JSON.stringify(next))
        window.dispatchEvent(new CustomEvent(PREFS_EVENT))
        return next
      } catch {
        return readPrefs()
      }
    }

    function usePrefs() {
      const [prefs, setPrefs] = useState(readPrefs)
      useEffect(() => {
        const onChange = () => setPrefs(readPrefs())
        window.addEventListener(PREFS_EVENT, onChange)
        return () => window.removeEventListener(PREFS_EVENT, onChange)
      }, [])
      return [prefs, writePrefs]
    }

    // ---------- 对话上方「收藏」页签（整页视图） ----------
    function ViewEntry(props) {
      return h('div', { className: 'dsh-sa-page' }, h(LibraryPanel, props || {}))
    }

    // ---------- 左下角快捷按钮 ----------
    function FooterEntry() {
      const open = () => {
        try {
          const sidebarRight = sidebarRightService || (ctx && ctx.get ? ctx.get('sidebarRight') : null)
          if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return
          if (
            typeof sidebarRight.isExpanded === 'function' &&
            typeof sidebarRight.active === 'function' &&
            sidebarRight.isExpanded()
          ) {
            const active = sidebarRight.active()
            if (active && active.kind === TAB_KIND) {
              if (typeof sidebarRight.hide === 'function') {
                sidebarRight.hide(active.id)
                return
              }
              if (typeof sidebarRight.toggleExpanded === 'function') {
                sidebarRight.toggleExpanded()
                return
              }
            }
          }
          sidebarRight.openTab(TAB_KIND)
        } catch {
          // 打不开就静默。
        }
      }
      return h(
        'button',
        { className: 'dsh-sa-footerbtn', type: 'button', title: t('tab.title'), onClick: open },
        '🔖',
      )
    }

    // ---------- 设置页（右下角 设置 → 收藏板） ----------
    function SettingsPanel() {
      const [prefs, writePrefs] = usePrefs()
      const [dir, setDir] = useState('')
      const [picking, setPicking] = useState(false)

      useEffect(() => {
        let alive = true
        api('state')
          .then((data) => {
            if (alive) setDir(data && typeof data.dir === 'string' ? data.dir : '')
          })
          .catch(() => {})
        return () => {
          alive = false
        }
      }, [])

      const chooseDir = useCallback(() => {
        if (picking) return
        setPicking(true)
        pickDirectory()
          .then((picked) => {
            if (!picked) {
              setPicking(false)
              return
            }
            api('set-dir', { dir: picked })
              .then(() => {
                setDir(picked)
                showToast(t('picked'))
                notifyChanged()
              })
              .catch((error) => showToast(t('dirFail') + (error && error.message ? error.message : String(error)), 'error'))
              .finally(() => setPicking(false))
          })
          .catch((error) => {
            setPicking(false)
            showToast(t('dirFail') + (error && error.message ? error.message : String(error)), 'error')
          })
      }, [picking])

      const toggleRow = (key, label) =>
        h('div', { className: 'dsh-sa-setrow' }, [
          h('div', { className: 'dsh-sa-setlabel' }, label),
          h('input', {
            className: 'dsh-sa-setcheck',
            type: 'checkbox',
            checked: !!prefs[key],
            onChange: (event) => writePrefs({ [key]: event.target.checked }),
          }),
        ])

      return h('div', { className: 'dsh-sa-settings' }, [
        h('div', { className: 'dsh-sa-settings-title' }, t('settings.title')),
        h('div', { className: 'dsh-sa-setcard' }, [
          h('div', { className: 'dsh-sa-setrow' }, [
            h('div', { className: 'dsh-sa-setmain' }, [
              h('div', { className: 'dsh-sa-setlabel' }, t('settings.dirTitle')),
              h('div', { className: 'dsh-sa-setdesc', title: dir }, dir || t('settings.dirEmpty')),
            ]),
            h(
              'button',
              { className: 'dsh-sa-setbtn', type: 'button', disabled: picking, onClick: chooseDir },
              dir ? t('list.pickAgain') : t('list.chooseDir'),
            ),
          ]),
        ]),
        h('div', { className: 'dsh-sa-setcard' }, [
          h('div', { className: 'dsh-sa-setrow' }, [
            h('div', { className: 'dsh-sa-setmain' }, [
              h('div', { className: 'dsh-sa-setlabel' }, t('settings.entryTitle')),
              h('div', { className: 'dsh-sa-setdesc' }, t('settings.entryDesc')),
            ]),
          ]),
          toggleRow('tabEntry', t('entry.tab')),
          toggleRow('footerEntry', t('entry.footer')),
        ]),
      ])
    }

    // ---------- 右侧栏面板 ----------
    function clipLine(text, max = 15) {
      const s = String(text ?? '').replace(/\s+/g, ' ').trim()
      const chars = Array.from(s)
      return chars.length > max ? chars.slice(0, max).join('') + '…' : s
    }

    function LibraryPanel(props) {
      const [state, setState] = useState({ dir: null, items: [] })
      const [loaded, setLoaded] = useState(false)
      const [search, setSearch] = useState('')
      const [pendingDelete, setPendingDelete] = useState(null)
      const [exportBusy, setExportBusy] = useState(false)
      const [dateFilter, setDateFilter] = useState('')

      const findWorkspaceOf = useCallback((workspaces, sessionId) => {
        if (!Array.isArray(workspaces) || !sessionId) return null
        return workspaces.find((w) => w && Array.isArray(w.sessionIds) && w.sessionIds.includes(sessionId)) || null
      }, [])

      const wsSnapshot =
        props && typeof props.useWorkspaces === 'function' ? props.useWorkspaces((s) => s) : null
      const wsItems = wsSnapshot && Array.isArray(wsSnapshot.items) ? wsSnapshot.items : null
      const localSid = props && typeof props.sessionId === 'string' ? props.sessionId : ''

      const local = useMemo(() => {
        try {
          const w = findWorkspaceOf(wsItems, localSid)
          const title =
            w && typeof w.title === 'string' ? w.title : w && typeof w.workspaceId === 'string' ? w.workspaceId : ''
          return {
            sessionId: localSid,
            workspaceTitle: title,
            sessionIds: w && Array.isArray(w.sessionIds) ? w.sessionIds : [],
          }
        } catch {
          return { sessionId: '', workspaceTitle: '', sessionIds: [] }
        }
      }, [wsItems, localSid, findWorkspaceOf])

      const load = useCallback(() => {
        api('state')
          .then((data) => {
            setState({ dir: data.dir || null, items: Array.isArray(data.items) ? data.items : [] })
            setLoaded(true)
          })
          .catch((error) => {
            setLoaded(true)
            showToast(t('loadedFail') + (error && error.message ? error.message : String(error)), 'error')
          })
      }, [])

      useEffect(() => {
        load()
        const unsubscribe = subscribe(load)
        return unsubscribe
      }, [load])

      const groups = useMemo(() => {
        const q = search.trim().toLowerCase()
        const scoped = state.items.filter((item) => {
          if (!item || typeof item !== 'object') return false
          if (!local.workspaceTitle) return true
          const ws = item.workspaceTitle || item.workspace || ''
          if (ws && ws === local.workspaceTitle) return true
          if (item.sessionId && (local.sessionIds.includes(item.sessionId) || item.sessionId === localSid)) return true
          return false
        })
        const dated =
          dateFilter === ''
            ? scoped
            : scoped.filter((item) => dateKeyOf(item.at) === dateFilter)
        const items =
          q === ''
            ? dated
            : dated.filter((item) => {
                const fields = [item.text, item.question, item.sessionTitle, item.workspaceTitle]
                  .filter((v) => typeof v === 'string')
                  .join('\n')
                  .toLowerCase()
                return fields.includes(q)
              })
        const byWs = new Map()
        for (const item of items) {
          const ws = item.workspaceTitle || item.workspace || t('list.unknown')
          if (!byWs.has(ws)) byWs.set(ws, new Map())
          const bySession = byWs.get(ws)
          const sessionKey = typeof item.sessionId === 'string' && item.sessionId !== '' ? item.sessionId : 'unknown'
          if (!bySession.has(sessionKey)) {
            bySession.set(sessionKey, { label: sessionLabel(item), entries: [] })
          }
          bySession.get(sessionKey).entries.push(item)
        }
        const list = []
        for (const [ws, bySession] of byWs) {
          const sessions = []
          for (const [sessionKey, group] of bySession) {
            const entries = group.entries
            entries.sort((a, b) => (b.at || 0) - (a.at || 0))
            sessions.push({ key: sessionKey, session: group.label, entries })
          }
          sessions.sort((a, b) => (b.entries[0]?.at || 0) - (a.entries[0]?.at || 0))
          list.push({ ws, sessions })
        }
        list.sort((a, b) => {
          const aLatest = a.sessions.reduce((m, s) => Math.max(m, s.entries[0]?.at || 0), 0)
          const bLatest = b.sessions.reduce((m, s) => Math.max(m, s.entries[0]?.at || 0), 0)
          return bLatest - aLatest
        })
        return list
      }, [state.items, search, dateFilter, local, localSid, t])

      const copyText = useCallback(
        (item) => {
          return () => {
            copyToClipboard(item.text)
            showToast(t('list.copied'))
          }
        },
        [t],
      )

      const del = useCallback(
        (item) => {
          return () => {
            if (pendingDelete !== item.id) {
              setPendingDelete(item.id)
              showToast(t('list.confirmDelete'))
              return
            }
            api('remove', { id: item.id })
              .then(() => {
                showToast(t('list.deleted'))
                notifyChanged()
                setPendingDelete(null)
                load()
              })
              .catch((error) => {
                setPendingDelete(null)
                showToast(t('fail') + (error && error.message ? error.message : String(error)), 'error')
              })
          }
        },
        [pendingDelete, load, t],
      )

      const doExport = useCallback(
        (level, scope) => {
          return () => {
            if (exportBusy) return
            setExportBusy(true)
            api('export', { level, ...scope })
              .then(() => showToast(t('list.exportDone')))
              .catch((error) => showToast(t('fail') + (error && error.message ? error.message : String(error)), 'error'))
              .finally(() => setExportBusy(false))
          }
        },
        [exportBusy, t],
      )

      if (!loaded) return h('div', { className: 'dsh-sa-panel' })

      const needDir = !state.dir

      return h('div', { className: 'dsh-sa-panel' }, [
        h('div', { className: 'dsh-sa-head' }, [
          h('div', { className: 'dsh-sa-title' }, t('list.title')),
          h('div', { className: 'dsh-sa-actions' }, [
            h(
              'button',
              {
                className: 'dsh-sa-btn',
                type: 'button',
                disabled: exportBusy || !state.dir,
                onClick: doExport('all', {}),
              },
              t('list.exportAll'),
            ),
            h(
              'button',
              {
                className: 'dsh-sa-btn',
                type: 'button',
                disabled: exportBusy || !state.dir || !local.workspaceTitle,
                onClick: doExport('workspace', { workspace: local.workspaceTitle }),
              },
              t('list.exportWorkspace'),
            ),
            h(
              'button',
              {
                className: 'dsh-sa-btn',
                type: 'button',
                disabled: exportBusy || !state.dir || !local.sessionId,
                onClick: doExport('session', { sessionId: local.sessionId }),
              },
              t('list.exportSession'),
            ),
          ]),
        ]),

        h('div', { className: 'dsh-sa-scope' }, [
          h(
            'span',
            { className: 'dsh-sa-scope-ws' },
            local.workspaceTitle ? t('list.scopeWorkspace') + local.workspaceTitle : t('list.scopeAll'),
          ),
          local.workspaceTitle ? h('span', { className: 'dsh-sa-scope-hint' }, t('list.scopeOnly')) : null,
        ]),

        h('div', { className: 'dsh-sa-search' }, [
          h('input', {
            className: 'dsh-sa-searchinput',
            type: 'search',
            placeholder: t('list.searchPlaceholder'),
            value: search,
            onInput: (event) => setSearch(event.target.value || ''),
          }),
          h('div', { className: 'dsh-sa-daterow' }, [
            h('span', { className: 'dsh-sa-datelabel' }, t('list.dateLabel')),
            h('input', {
              className: 'dsh-sa-dateinput',
              type: 'date',
              value: dateFilter,
              onChange: (event) => setDateFilter(event.target.value || ''),
            }),
            dateFilter
              ? h(
                  'button',
                  {
                    className: 'dsh-sa-btn dsh-sa-btn-mini',
                    type: 'button',
                    onClick: () => setDateFilter(''),
                  },
                  t('list.dateClear'),
                )
              : null,
          ]),
        ]),

        needDir
          ? h('div', { className: 'dsh-sa-needdir' }, [
              h('div', { className: 'dsh-sa-needdir-title' }, t('list.needDir')),
              h('div', { className: 'dsh-sa-hint' }, t('list.needDirHint')),
            ])
          : state.items.length === 0
            ? h('div', { className: 'dsh-sa-empty' }, [
                h('div', { className: 'dsh-sa-empty-title' }, t('list.empty')),
                h('div', { className: 'dsh-sa-hint' }, t('list.emptyHint')),
              ])
            : groups.length === 0
              ? h('div', { className: 'dsh-sa-empty' }, [
                  h('div', { className: 'dsh-sa-empty-title' }, t('list.filterEmpty')),
                ])
              : h(
                  'div',
                  { className: 'dsh-sa-groups' },
                  groups.map((group) =>
                    h(
                      'div',
                      { className: 'dsh-sa-group', key: 'ws:' + group.ws },
                      [
                        h('div', { className: 'dsh-sa-ws' }, group.ws),
                        ...group.sessions.map((sess) =>
                          h(
                            'div',
                            { className: 'dsh-sa-session', key: 'sess:' + group.ws + '|' + sess.key },
                            [
                              h('div', { className: 'dsh-sa-sessiontitle' }, sess.session),
                              ...sess.entries.map((item) =>
                                h('div', { className: 'dsh-sa-card', key: item.id }, [
                                  h('div', { className: 'dsh-sa-cardtext' }, item.text),
                                  item.question
                                    ? h('div', { className: 'dsh-sa-question' }, [
                                        h('span', { className: 'dsh-sa-questionlabel' }, t('list.questionLabel') + ': '),
                                        h('span', { title: item.question }, clipLine(item.question, 15)),
                                      ])
                                    : null,
                                  h('div', { className: 'dsh-sa-cardfoot' }, [
                                    h('span', { className: 'dsh-sa-time' }, formatTime(item.at)),
                                    h(
                                      'button',
                                      { className: 'dsh-sa-btn dsh-sa-btn-mini', type: 'button', onClick: copyText(item) },
                                      t('list.copy'),
                                    ),
                                    h(
                                      'button',
                                      {
                                        className:
                                          'dsh-sa-btn dsh-sa-btn-mini' +
                                          (pendingDelete === item.id ? ' dsh-sa-btn-danger' : ''),
                                        type: 'button',
                                        onClick: del(item),
                                      },
                                      pendingDelete === item.id ? t('list.confirmDelete') : t('list.delete'),
                                    ),
                                  ]),
                                ]),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
      ])
    }

    function copyToClipboard(text) {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          void navigator.clipboard.writeText(text)
          return
        }
      } catch {
        // 落到兜底。
      }
      try {
        const textarea = document.createElement('textarea')
        textarea.value = text
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      } catch {
        // 复制失败无救。
      }
    }

    function formatTime(at) {
      if (!at) return ''
      const date = new Date(at)
      const pad = (n) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    function dateKeyOf(at) {
      if (!at) return ''
      const date = new Date(at)
      if (Number.isNaN(date.getTime())) return ''
      const pad = (n) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    }

    function sessionLabel(item) {
      if (item && typeof item.sessionTitle === 'string' && item.sessionTitle.trim() !== '') return item.sessionTitle.trim()
      return t('list.untitledSession')
    }

    async function pickDirectory() {
      try {
        if (ctx && ctx.get) {
          const uiWorkspace = ctx.get('uiWorkspace')
          if (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function') {
            const dir = await uiWorkspace.pickDirectory()
            return typeof dir === 'string' ? dir : null
          }
        }
      } catch {
        // 落兜底。
      }
      const input = document.createElement('input')
      input.type = 'file'
      input.setAttribute('webkitdirectory', '')
      try {
        await new Promise((resolve) => {
          input.onchange = () => resolve(true)
          input.oncancel = () => resolve(false)
          input.click()
        })
      } catch {
        return null
      }
      const file = input.files && input.files.length > 0 ? input.files[0] : null
      if (!file) return null
      // 兜底分支拿不到绝对路径（webkitRelativePath 只是相对名），交给 Host 会乱建目录，按取消处理。
      return null
    }

    // ---------- 右侧栏标签页组件 ----------
    function LibraryTab(props) {
      return h(LibraryPanel, props || {})
    }

    // ---------- 样式 ----------
    // 组件安全包装：单个组件渲染崩了返回 null，绝不连坐整个界面。
    const safe = (name, Comp) => (props) => {
      try {
        return Comp(props)
      } catch (e) {
        try { console.error('[dsh-saved-answers] render ' + name + ' failed:', e) } catch {}
        return null
      }
    }

    const CSS_TEXT = `
    .dsh-sa-pill {
      position: absolute;
      visibility: hidden;
      display: inline-flex;
      align-items: center;
      padding: 5px 10px;
      border: 0;
      border-radius: 999px;
      corner-shape: round;
      overflow: hidden;
      background: var(--dsw-alias-button-floating-fill);
      --dsw-elevation-stroke-color: var(--dsw-alias-border-l3);
      color: var(--dsw-alias-label-primary);
      font: var(--dsw-font-xs-13);
      white-space: nowrap;
      box-shadow: var(--dsw-elevation-panel);
      cursor: pointer;
    }
    .dsh-sa-pill:hover, .dsh-sa-pill:focus-visible {
      background: var(--dsw-alias-button-floating-hover);
    }
    .dsh-sa-pill:disabled { opacity: 0.6; cursor: default; }
    .dsh-sa-panel {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px 14px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--dsw-alias-label-primary, #e6e6e6);
      box-sizing: border-box;
      height: 100%;
      overflow: auto;
      min-height: 0;
    }
    .dsh-sa-head { display: flex; flex-direction: column; gap: 8px; }
    .dsh-sa-title { font-size: 16px; font-weight: 600; color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .dsh-sa-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12));
      background: transparent;
      color: var(--dsw-alias-label-primary, #e6e6e6);
      border-radius: var(--dsw-radius-md, 8px);
      height: 28px;
      padding: 0 10px;
      font-size: 12px;
      line-height: 1;
      cursor: pointer;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .dsh-sa-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08)); }
    .dsh-sa-btn:disabled { opacity: 0.45; cursor: default; }
    .dsh-sa-btn-mini { height: 24px; padding: 0 8px; font-size: 11px; border-radius: var(--dsw-radius-sm, 6px); }
    .dsh-sa-btn-danger { border-color: var(--dsw-alias-state-error-primary, #d1242f); color: var(--dsw-alias-state-error-primary, #d1242f); }
    .dsh-sa-scope { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-3, rgba(255, 255, 255, 0.04)); font-size: 12px; color: var(--dsw-alias-label-secondary, #b3b3b3); }
    .dsh-sa-scope-ws { color: var(--dsw-alias-label-primary, #e6e6e6); font-weight: 500; }
    .dsh-sa-scope-hint { color: var(--dsw-alias-label-tertiary, #8b8b8b); }
    .dsh-sa-search { display: flex; flex-direction: column; gap: 8px; }
    .dsh-sa-daterow { display: flex; align-items: center; gap: 6px; }
    .dsh-sa-datelabel { font-size: 12px; color: var(--dsw-alias-label-tertiary, #8b8b8b); }
    .dsh-sa-dateinput { flex: 0 1 auto; height: 28px; padding: 0 8px; border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12)); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-3, transparent); color: var(--dsw-alias-label-primary, #e6e6e6); font-size: 12px; outline: none; }
    .dsh-sa-dateinput:focus { border-color: var(--dsw-alias-state-business-primary, #4d6bfe); }
    .dsh-sa-searchinput {
      width: 100%;
      box-sizing: border-box;
      height: 32px;
      padding: 0 10px;
      border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12));
      border-radius: var(--dsw-radius-md, 8px);
      background: var(--dsw-alias-bg-layer-3, transparent);
      color: var(--dsw-alias-label-primary, #e6e6e6);
      font-size: 13px;
      outline: none;
    }
    .dsh-sa-searchinput::placeholder { color: var(--dsw-alias-label-tertiary, #8b8b8b); }
    .dsh-sa-searchinput:focus { border-color: var(--dsw-alias-state-business-primary, #4d6bfe); }
    .dsh-sa-needdir, .dsh-sa-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 28px 8px; text-align: center; }
    .dsh-sa-needdir-title, .dsh-sa-empty-title { font-weight: 600; color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-hint { color: var(--dsw-alias-label-tertiary, #8b8b8b); font-size: 12px; line-height: 1.5; }
    .dsh-sa-groups { display: flex; flex-direction: column; gap: 14px; }
    .dsh-sa-group { display: flex; flex-direction: column; gap: 8px; }
    .dsh-sa-ws { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-tertiary, #8b8b8b); letter-spacing: 0.2px; }
    .dsh-sa-session { display: flex; flex-direction: column; gap: 6px; padding-left: 10px; border-left: 2px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.08)); }
    .dsh-sa-sessiontitle { font-weight: 600; font-size: 13px; color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-card {
      display: flex;
      flex-direction: column;
      gap: 6px;
      border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12));
      border-radius: var(--dsw-radius-md, 8px);
      padding: 10px 12px;
      background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-3, transparent));
    }
    .dsh-sa-cardtext { white-space: pre-wrap; word-break: break-word; line-height: 1.55; color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-question { font-size: 12px; color: var(--dsw-alias-label-secondary, #b3b3b3); border-left: 2px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.08)); padding-left: 8px; line-height: 1.5; }
    .dsh-sa-questionlabel { font-weight: 600; }
    .dsh-sa-cardfoot { display: flex; align-items: center; gap: 8px; }
    .dsh-sa-time { flex: 1 1 auto; color: var(--dsw-alias-label-tertiary, #8b8b8b); font-size: 11px; }
    .dsh-sa-toast {
      position: fixed;
      left: 50%;
      bottom: 96px;
      transform: translateX(-50%);
      z-index: 2147483000;
      background: var(--dsw-alias-inverse-surface, #1f2328);
      color: var(--dsw-alias-inverse-on-surface, #ffffff);
      padding: 10px 16px;
      border-radius: 8px;
      font-size: 13px;
      pointer-events: none;
      opacity: 0.97;
      transition: opacity 0.25s ease, transform 0.25s ease;
      max-width: min(80vw, 560px);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
    }
    .dsh-sa-toast-leave { opacity: 0; transform: translateX(-50%) translateY(6px); }
    .dsh-sa-toast-error { background: var(--dsw-alias-error, #d1242f); }
    .dsh-sa-page { padding: 20px 24px; height: 100%; overflow: auto; box-sizing: border-box; color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-page .dsh-sa-panel { padding: 0; height: auto; overflow: visible; }
    .dsh-sa-footerbtn { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex: 0 0 auto; padding: 0; background: transparent; border: none; border-radius: var(--dsw-radius-md, 8px); font-size: 15px; cursor: pointer; color: var(--dsw-alias-label-secondary, #b3b3b3); }
    .dsh-sa-footerbtn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08)); color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-settings { display: flex; flex-direction: column; gap: 14px; color: var(--dsw-alias-label-primary, #e6e6e6); font-size: 14px; }
    .dsh-sa-settings-title { margin: 0; font-size: 18px; line-height: 28px; font-weight: 500; }
    .dsh-sa-setcard { border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.08))); border-radius: var(--dsw-radius-xl, 12px); background: var(--dsw-alias-settings-card-fill, transparent); padding: 0 16px; }
    .dsh-sa-setrow { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 0; border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(255, 255, 255, 0.08)); }
    .dsh-sa-setrow:last-child { border-bottom: none; }
    .dsh-sa-setmain { min-width: 0; flex: 1 1 auto; }
    .dsh-sa-setlabel { font-size: 14px; font-weight: 500; color: var(--dsw-alias-label-primary, #e6e6e6); }
    .dsh-sa-setdesc { margin-top: 2px; font-size: 12px; color: var(--dsw-alias-label-tertiary, #8b8b8b); word-break: break-all; }
    .dsh-sa-setbtn { height: 32px; padding: 0 12px; border: 0.5px solid var(--dsw-alias-border-l3, rgba(255, 255, 255, 0.12)); border-radius: var(--dsw-radius-md, 8px); background: transparent; color: var(--dsw-alias-label-primary, #e6e6e6); font-size: 13px; cursor: pointer; }
    .dsh-sa-setbtn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08)); }
    .dsh-sa-setbtn:disabled { opacity: 0.45; cursor: default; }
    .dsh-sa-setcheck { width: 16px; height: 16px; accent-color: var(--dsw-alias-state-business-primary, #4d6bfe); cursor: pointer; }
    `

    // ---------- 插件 apply ----------
    function apply(pluginCtx) {
      ctx = pluginCtx
      const lang = pickLang()
      t = makeT(lang)
      try {
        const installStyle = () => {
          const style = document.createElement('style')
          style.setAttribute('data-dsh-saved-answers', 'style')
          style.textContent = CSS_TEXT
          document.head.appendChild(style)
          return () => {
            try {
              if (style.parentNode) style.parentNode.removeChild(style)
            } catch {
              // 已被移走。
            }
          }
        }
        if (pluginCtx && typeof pluginCtx.effect === 'function') {
          pluginCtx.effect(installStyle, 'dsh-saved-answers: styles')
        } else {
          installStyle()
        }
      } catch {
        // 样式失败不阻塞功能。
      }

      // 1. 双语文案
      try {
        const locale = pluginCtx.get('locale')
        if (locale && typeof locale.register === 'function') {
          locale.register('dsh-saved-answers', { zh: T.zh, en: T.en })
        }
      } catch {
        // locale 服务缺位不阻塞。
      }

      // 2. 选中胶囊按钮：挂进官方「引用文本」浮条里的 selection-actions 列表槽（与官方按钮并排显示）
      try {
        const slots = pluginCtx.get('slots')
        if (slots && typeof slots.inject === 'function') {
          slots.inject('conversation.chat.selection-actions', () => {
            if (!ctx || !ctx.slots) {
              try { console.error('[dsh-saved-answers] selection-actions: ctx.slots missing') } catch {}
              return () => {}
            }
            try {
              return ctx.slots.register(
                {
                  name: 'conversation.chat.selection-actions',
                  id: 'saved-answers',
                  order: 10,
                },
                safe('SaveSurface', SaveSurface),
              )
            } catch (error) {
              try { console.error('[dsh-saved-answers] selection-actions register failed:', error) } catch {}
              return () => {}
            }
          })
        }
      } catch (error) {
        try { console.error('[dsh-saved-answers] selection-actions inject failed:', error) } catch {}
      }

      // 入口开关：按 prefs 实时注册/注销槽位入口（取消开关 = 入口整个消失）
      const registerPrefEntry = (slotName, prefKey, makeDef, component, label) => {
        try {
          const slots = pluginCtx.get('slots')
          if (!slots || typeof slots.inject !== 'function') return
          slots.inject(slotName, () => {
            let dispose = null
            const sync = () => {
              const want = !!readPrefs()[prefKey]
              if (want) {
                if (dispose) return
                try {
                  dispose = ctx.slots.register(makeDef(), component)
                } catch (error) {
                  try { console.error('[dsh-saved-answers] register ' + label + ' failed:', error) } catch {}
                  dispose = null
                }
              } else if (dispose) {
                try { dispose() } catch {}
                dispose = null
              }
            }
            sync()
            window.addEventListener(PREFS_EVENT, sync)
            return () => {
              window.removeEventListener(PREFS_EVENT, sync)
              if (dispose) { try { dispose() } catch {}; dispose = null }
            }
          })
        } catch (error) {
          try { console.error('[dsh-saved-answers] inject ' + label + ' failed:', error) } catch {}
        }
      }

      // 4. 右侧栏标签页（两步注册）
      try {
        const slots = pluginCtx.get('slots')
        if (slots && typeof slots.inject === 'function') {
          slots.inject('sidebar.right.pane.tab', () => {
            if (!ctx || !ctx.slots) {
              return { name: 'sidebar.right.pane.tab', key: TAB_ID, children: {} }
            }
            return ctx.slots.register(
              {
                name: 'sidebar.right.pane.tab',
                key: TAB_ID,
                inject: () => ({ t: (key) => (key ? t(key) : key) }),
              },
              safe('LibraryTab', LibraryTab),
            )
          })
        }
      } catch {
        // 同上。
      }
      try {
        pluginCtx.inject(['sidebarRightTabs', 'sidebarRight'], (scope) => {
          const tabs = scope.get('sidebarRightTabs')
          const right = scope.get('sidebarRight')
          sidebarRightService = right || null
          if (!tabs || typeof tabs.register !== 'function') return
          scope.effect(() => {
            const dispose = tabs.register({
              id: TAB_ID,
              kind: TAB_KIND,
              priority: 'extension',
              keepMounted: true,
              title: () => t('tab.title'),
              guide: [
                {
                  id: 'saved-answers',
                  order: 40,
                  title: () => t('tab.title'),
                  description: () => t('tab.guideDesc'),
                },
              ],
            })
            return () => {
              sidebarRightService = null
              if (typeof dispose === 'function') dispose()
            }
          }, 'dsh-saved-answers: tab type')
        })
      } catch {
        // 同上。
      }

      // 5. 对话上方「收藏」页签（conversation.view，按设置开关注册/注销）
      registerPrefEntry(
        'conversation.view',
        'tabEntry',
        () => ({
          name: 'conversation.view',
          id: 'saved-answers-view',
          order: 90,
          label: () => t('tab.title'),
        }),
        safe('ViewEntry', ViewEntry),
        'view entry',
      )

      // 5.5 设置页（右下角 设置 → 收藏板）
      try {
        const slots = pluginCtx.get('slots')
        if (slots && typeof slots.inject === 'function') {
          slots.inject('settings.section', () => {
            if (!ctx || !ctx.slots) {
              return { name: 'settings.section', id: 'saved-answers-settings', children: {} }
            }
            return ctx.slots.register(
              {
                name: 'settings.section',
                id: 'saved-answers-settings',
                order: 40,
                label: () => t('settings.nav'),
              },
              safe('SettingsPanel', SettingsPanel),
            )
          })
        }
      } catch {
        // 设置页注册失败：设置项不出现，不崩插件。
      }

      // 6. 左下角快捷按钮（sidebar.footer.action，按设置开关注册/注销）
      registerPrefEntry(
        'sidebar.footer.action',
        'footerEntry',
        () => ({
          name: 'sidebar.footer.action',
          id: 'saved-answers-footer',
          order: 20,
          label: () => t('tab.title'),
        }),
        safe('FooterEntry', FooterEntry),
        'footer entry',
      )

      return () => {
        ctx = null
      }
    }

    return {
      inject: ['slots', 'locale', 'sessions', 'uiConversation', 'workspaces'],
      apply,
    }
  },
})
