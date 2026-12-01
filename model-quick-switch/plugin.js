/**
 * model-quick-switch ，Hermes Desktop換模型狀態不清的插件解決方案。
 *
 * 為什麼存在：核心的 composer pill 在切換後有時不會重畫（上游 #150011），
 * 而且它的切換走 config.set，回合中被延後。這支插件改用 slash.exec 送
 * `/model <id> --provider <slug>`，並且自己向 gateway 讀回權威狀態，
 * 所以「畫面上顯示的」跟「下一輪真的會跑的」是同一個來源。
 *
 * 位置：~/.hermes/desktop-plugins/model-quick-switch/plugin.js
 */

import {
  Button,
  Codicon,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  PALETTE_AREA,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tip,
  atom,
  cn,
  haptic,
  host,
  useI18n,
  useValue
} from '@hermes/plugin-sdk'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'model-quick-switch'
const PIN_KEY = 'pinned-models'
const LANGUAGE_KEY = 'language'
const CHIP_DISPLAY_KEY = 'chip-display'
const SORT_KEY = 'model-sort'
const EFFORT_KEY = 'reasoning-presets'
const HERMES_PRESET_KEY = 'hermes.desktop.model-presets'
const EFFORT_LEVELS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']
const ACCENT = 'text-(--ui-accent)'
const MUTED = 'text-(--ui-text-tertiary)'
// Size the first column from the list, not from each row's varying controls.
const ROW_LAYOUT_CSS = `
@container model-quick-switch-list (min-width: 26rem) {
  [data-mqs-pick] {
    display: grid;
    grid-template-columns: minmax(0, 57cqi) minmax(0, 1fr);
    align-items: baseline;
    column-gap: .75rem;
  }
}`

const copyByLanguage = {
  'zh-Hant': {
    title: '切換模型',
    model: '模型',
    current: route => `目前：${route}`,
    effortPreset: label => `思考強度預設：${label}`,
    effortHint: '選取模型時套用',
    followHermes: '沿用 Hermes',
    levels: { none: '關閉', minimal: '最低', low: '低', medium: '中', high: '高', xhigh: '極高', max: 'Max', ultra: 'Ultra' },
    effortNotSaved: '未能儲存思考強度預設。',
    effortUnconfirmed: '模型已就緒，但尚未確認思考強度。',
    nextTurn: '已排定下一輪套用。',
    search: '搜尋模型或供應商',
    showAll: '全部模型',
    showEnabled: '已啟用模型',
    sort: '模型排序',
    sortOptions: {
      original: '原有順序',
      model: '模型名稱',
      provider: '供應商'
    },
    sortDirection: '排序方向',
    sortAscending: '升冪',
    sortDescending: '降冪',
    sortNotSaved: '排序已變更，但未能儲存。',
    modelDisplayNote: '切換模型後，Hermes Desktop 對話區可能仍顯示舊模型。請以本插件畫面上方顯示的模型為準。',
    close: '關閉',
    language: '切換為英文',
    chipDisplay: '狀態列顯示',
    showModelName: '顯示模型名稱',
    showProvider: '顯示供應商',
    chipDisplayNotSaved: '狀態列顯示已變更，但未能儲存。',
    pin: '釘選',
    unpin: '取消釘選',
    loading: '載入中…',
    switching: '切換中…',
    noMatches: '找不到符合的模型',
    noModels: '沒有可用的模型',
    noEnabled: '沒有已啟用的模型',
    loadFailed: '無法載入模型。',
    retry: '重試',
    noSession: '先在這段對話送出一則訊息。',
    busy: '等這輪回覆結束後再切換。',
    confirmation: (model, provider) => `要切換到 ${model}（${provider}）嗎？`,
    cancel: '取消',
    switchAnyway: '仍要切換',
    switched: model => `已切換到 ${model}`,
    switchFailed: '切換失敗，請再試一次。',
    switchUnconfirmed: '尚未確認切換結果，請重開清單查看。',
    wrongModel: (model, provider) => `未切到指定模型，目前是 ${model}${provider ? `（${provider}）` : ''}。`,
    sessionChanged: '對話已切換，請重新選取模型。',
    languageNotSaved: '語言已切換，但未能儲存。'
  },
  en: {
    title: 'Switch model',
    model: 'Model',
    current: route => `Current: ${route}`,
    effortPreset: label => `Reasoning preset: ${label}`,
    effortHint: 'Applies when you select the model',
    followHermes: 'Follow Hermes',
    levels: { none: 'Off', minimal: 'Min', low: 'Low', medium: 'Med', high: 'High', xhigh: 'X-High', max: 'Max', ultra: 'Ultra' },
    effortNotSaved: 'Could not save the reasoning preset.',
    effortUnconfirmed: 'Model ready, but reasoning effort is not confirmed.',
    nextTurn: 'Queued for the next turn.',
    search: 'Search models or providers',
    showAll: 'All models',
    showEnabled: 'Enabled models',
    sort: 'Sort models',
    sortOptions: {
      original: 'Original order',
      model: 'Model name',
      provider: 'Provider'
    },
    sortDirection: 'Sort direction',
    sortAscending: 'Ascending',
    sortDescending: 'Descending',
    sortNotSaved: 'Sort order changed but could not be saved.',
    modelDisplayNote: 'After a switch, the Hermes Desktop chat may still show the previous model. Check “Current” here for the active model.',
    close: 'Close',
    language: 'Switch to Traditional Chinese',
    chipDisplay: 'Status bar display',
    showModelName: 'Show model name',
    showProvider: 'Show provider',
    chipDisplayNotSaved: 'Status bar display changed but could not be saved.',
    pin: 'Pin',
    unpin: 'Unpin',
    loading: 'Loading…',
    switching: 'Switching…',
    noMatches: 'No matching models',
    noModels: 'No available models',
    noEnabled: 'No enabled models',
    loadFailed: 'Could not load models.',
    retry: 'Retry',
    noSession: 'Send a message in this chat first.',
    busy: 'Wait for this reply to finish before switching.',
    confirmation: (model, provider) => `Switch to ${model} (${provider})?`,
    cancel: 'Cancel',
    switchAnyway: 'Switch anyway',
    switched: model => `Switched to ${model}`,
    switchFailed: 'Could not switch models. Try again.',
    switchUnconfirmed: 'Switch not confirmed. Reopen the list to check.',
    wrongModel: (model, provider) => `Selected model not applied. Current: ${model}${provider ? ` (${provider})` : ''}.`,
    sessionChanged: 'The chat changed. Select the model again.',
    languageNotSaved: 'Language changed but could not be saved.'
  }
}

const sortFields = Object.keys(copyByLanguage.en.sortOptions)
const modelCollator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

function readSort(storage) {
  const saved = storage.get(SORT_KEY)
  // Existing preferences encode the field and direction in a single string.
  if (typeof saved === 'string') {
    const [field, direction, extra] = saved.split('-')
    if (field !== 'original' && sortFields.includes(field) && extra === undefined &&
        (direction === 'asc' || direction === 'desc')) {
      return { field, descending: direction === 'desc' }
    }
  }
  return { field: 'original', descending: false }
}

function sortRows(rows, pins, field, descending) {
  const pinOrder = new Map(pins.map((key, index) => [key, index]))
  const column = field === 'provider' ? 'name' : 'model'
  const direction = descending ? -1 : 1

  return rows.toSorted((a, b) => {
    const aRank = pinOrder.get(a.key) ?? pins.length
    const bRank = pinOrder.get(b.key) ?? pins.length
    if (aRank !== bRank || field === 'original' || aRank < pins.length) {
      return aRank - bRank
    }

    return direction * modelCollator.compare(a[column], b[column])
  })
}

function resolveLanguage(override, appLocale) {
  if (override === 'zh-Hant' || override === 'en') {
    return override
  }

  const locale = appLocale || document.documentElement.lang || navigator.language || ''

  return /^(zh|cmn|yue|wuu|nan|hak|lzh)([-_]|$)/i.test(locale.trim()) ? 'zh-Hant' : 'en'
}

/*
 * Bootstrap Icons v1.13.1 — translate.svg (SVG paths unchanged).
 * https://github.com/twbs/icons/blob/v1.13.1/icons/translate.svg
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2019-2024 The Bootstrap Authors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
function LanguageIcon() {
  return jsxs('svg', {
    'aria-hidden': true,
    focusable: 'false',
    className: 'size-4',
    viewBox: '0 0 16 16',
    fill: 'currentColor',
    children: [
      jsx('path', { d: 'M4.545 6.714 4.11 8H3l1.862-5h1.284L8 8H6.833l-.435-1.286zm1.634-.736L5.5 3.956h-.049l-.679 2.022z' }),
      jsx('path', { d: 'M0 2a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v3h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3H2a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1zm7.138 9.995q.289.451.63.846c-.748.575-1.673 1.001-2.768 1.292.178.217.451.635.555.867 1.125-.359 2.08-.844 2.886-1.494.777.665 1.739 1.165 2.93 1.472.133-.254.414-.673.629-.89-1.125-.253-2.057-.694-2.82-1.284.681-.747 1.222-1.651 1.621-2.757H14V8h-3v1.047h.765c-.318.844-.74 1.546-1.272 2.13a6 6 0 0 1-.415-.492 2 2 0 0 1-.94.31' })
    ]
  })
}

/** 權威狀態：從 gateway 讀回，不是前端的樂觀值。 */
const authority = atom({ sessionId: '', model: '', provider: '', providers: [], effort: '' })
let catalogReadVersion = 0
let switchInFlight = false

const readSessionId = () =>
  host.state.focusedSessionId.get() || host.state.activeSessionId.get() || ''

const requestTarget = () => ({ sessionId: readSessionId(), gateway: host.getGateway?.() })
const isCurrentTarget = ({ sessionId, gateway }) =>
  sessionId === readSessionId() && gateway === host.getGateway?.()
const requestOn = ({ gateway }) => gateway ? gateway.request.bind(gateway) : host.request

const shortModel = model => {
  const id = String(model || '')

  return (id.includes('/') ? id.split('/').pop() : id).replace(/-(\d{4,})$/, '')
}

// ── 跟核心「編輯模型」同步 ────────────────────────────────────────────────
// 核心把使用者的開/關存在 localStorage：`visible-models` 是 provider::model
// 的白名單，`known-models` 是「上次整理時已經存在」的快照（所以新模型不會
// 被舊白名單吃掉）。這裡移植同一套規則，清單就跟核心選單長得一樣。
const VISIBLE_KEY = 'hermes.desktop.visible-models'
const KNOWN_KEY = 'hermes.desktop.known-models'
const DEFAULT_VISIBLE_PER_PROVIDER = 50

const modelKey = (provider, model) => `${provider}::${model}`
const providerSentinel = provider => `${provider}::`
const isSentinel = key => key.endsWith('::')

function asRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function readChipDisplay(storage) {
  try {
    const value = asRecord(storage.get(CHIP_DISPLAY_KEY))
    return { model: value.model !== false, provider: value.provider !== false }
  } catch {
    return { model: true, provider: true }
  }
}

function readHermesPresets() {
  try {
    return asRecord(JSON.parse(window.localStorage.getItem(HERMES_PRESET_KEY)))
  } catch {
    return {}
  }
}

function effortLevel(value) {
  const normalized = value === false || value === 'disabled' || value === 'false' ? 'none' : value
  return EFFORT_LEVELS.includes(normalized) ? normalized : ''
}

function rowPreset(row, overrides, hermesPresets) {
  const allowed = effort => row.levels.includes(effort) ? effort : ''
  const override = allowed(effortLevel(overrides[row.key]))
  const inherited = allowed(effortLevel(hermesPresets[row.key]?.effort))
  return { override, effort: override || inherited }
}

function readKeySet(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey)

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw)

    return Array.isArray(parsed) ? new Set(parsed.filter(item => typeof item === 'string')) : null
  } catch {
    return null
  }
}

/** base 與它的 `-fast` 變體合成一列；日期快照被滾動別名代表時略過。 */
function collapseFamilies(models) {
  const present = new Set(models)
  const families = []
  const consumed = new Set()

  for (const model of models) {
    if (consumed.has(model)) {
      continue
    }

    if (/-fast$/i.test(model) && present.has(model.replace(/-fast$/i, ''))) {
      continue
    }

    if (/-\d{8}$/.test(model) && present.has(model.replace(/-\d{8}$/, ''))) {
      continue
    }

    const fastId = `${model}-fast`

    families.push({ fastId: present.has(fastId) ? fastId : null, id: model })
    consumed.add(model)

    if (present.has(fastId)) {
      consumed.add(fastId)
    }
  }

  return families
}

function expandProviderDefaults(provider, target, admit = () => true) {
  const families = collapseFamilies(provider.models ?? [])
  const featured = provider.featured_models ?? []
  const defaults = featured.length
    ? families.filter(family => featured.includes(family.id))
    : families.slice(0, DEFAULT_VISIBLE_PER_PROVIDER)

  for (const family of defaults) {
    const key = modelKey(provider.slug, family.id)

    if (admit(key)) {
      target.add(key)
    }
  }
}

function resolveVisibleKeys(stored, providers, known) {
  if (!stored) {
    const target = new Set()

    for (const provider of providers) {
      expandProviderDefaults(provider, target)
    }

    return target
  }

  if (stored.size === 0) {
    return new Set()
  }

  const next = new Set(stored)

  for (const provider of providers) {
    if (stored.has(providerSentinel(provider.slug))) {
      continue
    }

    const prefix = `${provider.slug}::`
    const hasStoredProvider = [...stored].some(key => key.startsWith(prefix) && !isSentinel(key))

    if (!hasStoredProvider) {
      expandProviderDefaults(provider, next)
    } else if (known) {
      expandProviderDefaults(provider, next, key => !known.has(key))
    }
  }

  return next
}

function effectiveVisibleKeys(stored, providers, known) {
  const next = resolveVisibleKeys(stored, providers, known)

  for (const key of [...next]) {
    if (isSentinel(key)) {
      next.delete(key)
    }
  }

  return next
}

/** 使用者是否真的整理過清單（沒整理過就走核心的預設規則）。 */
const hasCuratedModels = () => readKeySet(VISIBLE_KEY) !== null

async function readCatalog(target = requestTarget(), withEffort = false) {
  const { sessionId } = target
  const version = ++catalogReadVersion
  const request = requestOn(target)
  const [res, configured] = await Promise.all([
    request('model.options', { ...(sessionId ? { session_id: sessionId } : {}), explicit_only: true }),
    withEffort && sessionId
      ? request('config.get', { key: 'reasoning', session_id: sessionId }).catch(() => null)
      : null
  ])
  const providers = Array.isArray(res?.providers) ? res.providers : []
  const model = String(res?.model || '')
  const provider = String(res?.provider || '')
  const previous = authority.get()
  const sameRoute = previous.sessionId === sessionId && previous.model === model && previous.provider === provider
  const supportsEffort = providers.some(row =>
    [row.slug, row.name, ...(row.aliases || [])].includes(provider) && row.capabilities?.[model]?.reasoning === true)

  const catalog = {
    sessionId,
    model,
    provider,
    providers,
    effort: supportsEffort ? (withEffort ? effortLevel(configured?.value) : sameRoute ? previous.effort : '') : ''
  }

  if (version === catalogReadVersion && isCurrentTarget(target)) {
    authority.set(catalog)
  }

  return catalog
}

function Chip({ copy, display, language, onOpen }) {
  const current = useValue(authority)
  const draft = useValue(host.state.model)
  const focusedId = useValue(host.state.focusedSessionId)
  const activeId = useValue(host.state.activeSessionId)
  const route = current.sessionId === (focusedId || activeId || '') ? current : null
  const model = display.model ? route?.model || draft || '' : ''
  const provider = display.provider && route?.provider
    ? route.providers.find(item => [item.slug, item.name, ...(item.aliases || [])].includes(route.provider))?.name || route.provider
    : ''
  const label = [model, provider].filter(Boolean).join(':')

  return jsx(Tip, {
    label: label ? `${copy.title} · ${label}` : copy.title,
    children: jsxs('button', {
      className: cn(
        'inline-flex h-full min-w-0 items-center gap-1 px-1.5 text-[0.6875rem] transition-colors',
        'text-(--ui-text-tertiary) hover:bg-(--chrome-action-hover) hover:text-foreground'
      ),
      'aria-label': label ? `${copy.title}: ${label}` : copy.title,
      'aria-haspopup': 'dialog',
      lang: language,
      type: 'button',
      onClick: () => {
        haptic('tap')
        onOpen()
      },
      children: [
        jsx(Codicon, { className: 'shrink-0', name: 'chip', size: '1em' }, 'icon'),
        (display.model || provider) ? jsxs('span', {
          className: 'inline-flex min-w-0 items-baseline',
          children: [
            display.model ? jsx('span', { className: 'min-w-0 max-w-36 truncate', children: shortModel(model) || copy.model }) : null,
            display.model && provider ? jsx('span', { className: 'shrink-0', children: ':' }) : null,
            provider ? jsx('span', { className: 'min-w-0 truncate', style: { maxWidth: '7rem' }, children: provider }) : null
          ]
        }) : null
      ]
    })
  })
}

function ChipDisplayMenu({ copy, display, onToggle }) {
  const options = [['model', copy.showModelName], ['provider', copy.showProvider]]
  return jsxs(DropdownMenu, {
    children: [
      jsx(DropdownMenuTrigger, {
        asChild: true,
        children: jsx(Button, {
          'aria-label': copy.chipDisplay,
          title: copy.chipDisplay,
          size: 'icon-sm',
          variant: 'outline',
          type: 'button',
          children: jsx(Codicon, { 'aria-hidden': true, name: 'settings-gear', size: '0.875rem' })
        })
      }),
      jsx(DropdownMenuContent, {
        align: 'end',
        'aria-label': copy.chipDisplay,
        children: options.map(([field, label]) => jsx(DropdownMenuItem, {
          role: 'menuitemcheckbox',
          'aria-checked': display[field],
          onSelect: event => {
            event.preventDefault()
            onToggle(field)
          },
          children: jsxs('span', {
            className: 'flex w-full items-center justify-between gap-2',
            children: [label, jsx('span', {
              className: 'size-4 shrink-0',
              'aria-hidden': true,
              children: display[field] ? jsx(Codicon, { name: 'check', size: '0.75rem' }) : null
            })]
          })
        }, field))
      })
    ]
  })
}

function EffortPreset({ copy, row, preset, disabled, onChange }) {
  const name = `${row.model} · ${row.name}`
  return jsxs(DropdownMenu, {
    children: [
      jsx(DropdownMenuTrigger, {
        asChild: true,
        children: jsxs('button', {
          'aria-label': copy.effortPreset(name),
          title: copy.effortPreset(preset.effort ? copy.levels[preset.effort] : copy.followHermes),
          type: 'button',
          disabled,
          className: cn(
            'inline-flex shrink-0 items-center gap-1 rounded-sm px-1 text-xs hover:text-foreground',
            'data-[state=open]:opacity-100 focus-visible:opacity-100',
            !preset.effort && 'opacity-0 group-hover/menu-item:opacity-100 group-focus-within/menu-item:opacity-100',
            MUTED
          ),
          children: [
            preset.effort ? jsx('span', { children: copy.levels[preset.effort] }) : null,
            jsx(Codicon, { 'aria-hidden': true, name: 'chevron-down', size: '0.75rem' })
          ]
        })
      }),
      jsx(DropdownMenuContent, {
        align: 'end',
        'aria-label': copy.effortPreset(name),
        children: [
          jsx('div', { className: cn('px-2 py-1 text-xs', MUTED), children: copy.effortHint }, 'hint'),
          ...['', ...row.levels].map(level => jsx(DropdownMenuItem, {
            role: 'menuitemradio',
            'aria-checked': preset.override === level,
            onSelect: () => onChange(level),
            children: jsxs('span', {
              className: 'flex w-full items-center justify-between gap-2',
              children: [
                level ? copy.levels[level] : copy.followHermes,
                preset.override === level ? jsx(Codicon, { 'aria-hidden': true, name: 'check', size: '0.75rem' }) : null
              ]
            })
          }, level || 'hermes'))
        ]
      })
    ]
  })
}

function Row({ copy, row, pinned, busy, preset, onEffort, onSwitch, onPin }) {
  const key = `${row.slug}::${row.model}`
  const active = busy === key

  return jsxs('div', {
    className: cn(
      'group/menu-item flex items-center gap-2 rounded-md px-2 py-1',
      'hover:bg-(--chrome-action-hover)',
      row.isCurrent && 'bg-(--chrome-action-hover)'
    ),
    children: [
      jsxs('button', {
        className: 'flex min-w-0 flex-1 flex-col text-left',
        'data-mqs-pick': '',
        'aria-current': row.isCurrent || undefined,
        'aria-label': `${row.model} · ${row.name}`,
        disabled: Boolean(busy),
        type: 'button',
        onClick: onSwitch,
        children: [
          jsx('span', {
            className: cn('truncate text-xs', row.isCurrent ? 'text-foreground' : 'text-(--ui-text-secondary)'),
            title: row.model,
            children: row.model
          }),
          jsxs('span', {
            className: 'flex min-w-0 items-baseline gap-2',
            children: [
              jsx('span', {
                className: cn('min-w-0 truncate text-[0.625rem]', MUTED),
                title: row.name,
                children: row.name
              }),
              active ? jsx('span', { className: cn('shrink-0 text-[0.625rem]', ACCENT), role: 'status', children: copy.switching }) : null
            ]
          })
        ]
      }),
      row.levels.length ? jsx(EffortPreset, { copy, row, preset, disabled: Boolean(busy), onChange: onEffort }) : null,
      jsx('button', {
        className: cn('shrink-0 px-1 text-xs', pinned ? ACCENT : MUTED),
        'aria-label': `${pinned ? copy.unpin : copy.pin}: ${row.model}`,
        title: pinned ? copy.unpin : copy.pin,
        type: 'button',
        onClick: onPin,
        children: pinned ? '★' : '☆'
      })
    ]
  })
}

function Switcher({ copy, ctx, display, language, onDisplayToggle, onLanguageChange, onOpenChange, open }) {
  const current = useValue(authority)
  const focusedId = useValue(host.state.focusedSessionId)
  const activeId = useValue(host.state.activeSessionId)
  const sessionId = focusedId || activeId || ''
  const previousSession = useRef(sessionId)
  const [busy, setBusy] = useState('')
  const [loadFailed, setLoadFailed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState(null)
  const [pins, setPins] = useState([])
  const [overrides, setOverrides] = useState(() => asRecord(ctx.storage.get(EFFORT_KEY)))
  const [hermesPresets, setHermesPresets] = useState(readHermesPresets)
  const refreshVersion = useRef(0)
  const [query, setQuery] = useState('')
  const [{ field: sortField, descending: sortDescending }, setSort] = useState(() => readSort(ctx.storage))
  const directionLabel = sortField === 'original'
    ? copy.sortDirection
    : `${copy.sortDirection}: ${sortDescending ? copy.sortDescending : copy.sortAscending}`
  // 預設跟核心的「編輯模型」一致：只列使用者打開的。
  const [onlyVisible, setOnlyVisible] = useState(() => hasCuratedModels())

  const refresh = async () => {
    const version = ++refreshVersion.current
    setLoading(true)
    setLoadFailed(false)

    try {
      await readCatalog(requestTarget(), true)
    } catch {
      if (version === refreshVersion.current) setLoadFailed(true)
    } finally {
      if (version === refreshVersion.current) setLoading(false)
    }
  }

  useEffect(() => {
    const sessionChanged = previousSession.current !== sessionId
    previousSession.current = sessionId
    if (open) {
      // localStorage 的偏好是啟動後才由後端同步進來的，所以每次開都重判一次。
      setOnlyVisible(hasCuratedModels())
      setHermesPresets(readHermesPresets())
      void refresh()
    } else {
      setPending(null)
      if (sessionChanged) void readCatalog(requestTarget()).catch(() => undefined)
    }
  }, [open, sessionId])

  useEffect(() => {
    let alive = true

    void Promise.resolve(ctx.storage.get(PIN_KEY))
      .then(value => {
        if (alive && Array.isArray(value)) {
          setPins(value)
        }
      })
      .catch(() => undefined)

    return () => {
      alive = false
    }
  }, [])

  const rows = useMemo(() => {
    const providerRows = current.providers || []
    const visible = onlyVisible
      ? effectiveVisibleKeys(readKeySet(VISIBLE_KEY), providerRows, readKeySet(KNOWN_KEY))
      : null
    const out = []

    for (const provider of providerRows) {
      const slug = String(provider?.slug || provider?.name || '')
      const name = String(provider?.name || slug)
      const providerIds = [slug, name, ...(provider.aliases || [])]

      for (const family of collapseFamilies((provider?.models || []).map(String))) {
        const caps = provider.capabilities?.[family.id]
        // The stable catalog reports support and disable, not the exact provider wire scale.
        const levels = caps?.reasoning === true
          ? EFFORT_LEVELS.filter(level => level !== 'none' || caps.can_disable_reasoning !== false)
          : []
        const isCurrent =
          (family.id === current.model && (providerIds.includes(current.provider) || !current.provider)) ||
          (family.fastId !== null && family.fastId === current.model && providerIds.includes(current.provider))

        // 被關掉的模型不收，但「目前正在跑的那一顆」一定要在——不然使用者會找不到自己現在用什麼。
        if (visible && !visible.has(modelKey(slug, family.id)) && !isCurrent) {
          continue
        }

        out.push({
          isCurrent,
          key: `${slug}::${family.id}`,
          levels,
          model: family.id,
          name,
          providerIds,
          slug
        })
      }
    }

    const needle = query.trim().toLowerCase()
    const filtered = needle
      ? out.filter(row => row.model.toLowerCase().includes(needle) || row.slug.toLowerCase().includes(needle))
      : out

    return sortRows(filtered, pins, sortField, sortDescending)
  }, [current.providers, current.model, current.provider, pins, query, onlyVisible, sortField, sortDescending])

  const updateSort = (field, descending) => {
    if (!sortFields.includes(field)) {
      return
    }

    const mode = field === 'original' ? field : `${field}-${descending ? 'desc' : 'asc'}`
    setSort({ field, descending: field !== 'original' && descending })
    try {
      ctx.storage.set(SORT_KEY, mode)
      if (ctx.storage.get(SORT_KEY) === mode) {
        return
      }
    } catch {
      // Keep the selected order for the current window.
    }
    host.notify({ kind: 'error', message: copy.sortNotSaved })
  }

  const togglePin = async key => {
    const next = pins.includes(key) ? pins.filter(item => item !== key) : [key, ...pins]

    setPins(next)
    await Promise.resolve(ctx.storage.set(PIN_KEY, next)).catch(() => undefined)
  }

  const saveEffort = (row, level) => {
    if (switchInFlight || (level && !row.levels.includes(level))) return
    try {
      const next = { ...asRecord(ctx.storage.get(EFFORT_KEY)) }
      if (level) next[row.key] = level
      else delete next[row.key]
      ctx.storage.set(EFFORT_KEY, next)
      const saved = asRecord(ctx.storage.get(EFFORT_KEY))
      if ((saved[row.key] || '') === level) {
        setOverrides(saved)
        return
      }
    } catch {
      // A refused save must not look like an armed preset.
    }
    host.notify({ kind: 'error', message: copy.effortNotSaved })
  }

  const runSwitch = async (row, confirmed) => {
    if (switchInFlight) return
    const target = confirmed ? row.target : requestTarget()
    const { sessionId, gateway } = target
    const request = requestOn(target)
    const warn = message => host.notify({ kind: 'error', message })

    if (!sessionId) { warn(copy.noSession); return }
    if (!isCurrentTarget(target) || (!confirmed && current.sessionId !== sessionId)) {
      setPending(null)
      warn(copy.sessionChanged)
      return
    }
    if (host.state.busy.get()) { warn(copy.busy); return }
    if ([row.model, row.slug].some(id => !id || /^-|\s/.test(id)) || row.model === 'reset') {
      warn(copy.switchFailed)
      return
    }

    switchInFlight = true
    setBusy(row.key)
    setPending(null)
    let commandReturned = false
    let checkingEffort = false
    try {
      let effort = confirmed ? row.effort : rowPreset(row, overrides, readHermesPresets()).effort
      if (!confirmed && !effort && row.levels.length) {
        const inherited = effortLevel((await request('config.get', { key: 'reasoning' }, 2500).catch(() => null))?.value)
        if (row.levels.includes(inherited)) effort = inherited
        if (!isCurrentTarget(target)) return
        if (host.state.busy.get()) { warn(copy.busy); return }
      }

      const previous = authority.get()
      const matches = data => data.model === row.model && row.providerIds.includes(data.provider)
      let effortOnly = false
      if (!confirmed && effort && previous.sessionId === sessionId && matches(previous)) {
        const live = await readCatalog(target)
        if (!isCurrentTarget(target)) return
        if (host.state.busy.get()) { warn(copy.busy); return }
        effortOnly = matches(live)
      }
      const structured = effort && gateway?.sessionWire === 'canonical'
      const legacy = effort && gateway?.sessionWire === 'legacy'
      const modelValue = `${row.model} --provider ${row.slug}`
      const reasoningParams = { session_id: sessionId, key: 'reasoning', value: effort }
      let result
      if (effortOnly) {
        checkingEffort = true
        result = await request('config.set', reasoningParams)
      } else if (structured) {
        result = await request('session.model', {
          session_id: sessionId,
          payload: { model: row.model, provider: row.slug, reasoning: effort },
          ...(confirmed && row.token ? { confirm: row.token } : {})
        })
      } else if (legacy) {
        result = await request('config.set', {
          session_id: sessionId, key: 'model', value: `${modelValue} --reasoning ${effort} --session`,
          ...(confirmed ? { confirm_expensive_model: true } : {})
        })
      } else {
        result = await request('slash.exec', {
          session_id: sessionId, command: `model ${modelValue}`,
          ...(confirmed ? { confirm_expensive_model: true } : {})
        })
      }

      if (!isCurrentTarget(target)) return
      if (result?.confirm_required) {
        setPending({ ...row, target, effort, token: result.confirm, message: String(result.confirm_message || '') })
        return
      }
      if (result?.status === 'deferred' || result?.deferred === true) {
        host.notify({ kind: 'info', message: copy.nextTurn })
        return
      }

      commandReturned = true
      if (!effortOnly && !structured && !legacy) await new Promise(resolve => setTimeout(resolve, 350))
      if (!isCurrentTarget(target)) return
      let catalog = await readCatalog(target, true)
      if (!isCurrentTarget(target)) return
      if (!matches(catalog)) {
        warn(catalog.model ? copy.wrongModel(catalog.model, catalog.provider) : copy.switchUnconfirmed)
        return
      }

      // Hosts that do not expose their wire: only write after confirming the exact route.
      if (effort && !effortOnly && !structured && !legacy) {
        checkingEffort = true
        if (host.state.busy.get()) { warn(copy.effortUnconfirmed); return }
        const applied = await request('config.set', reasoningParams)
        if (!isCurrentTarget(target)) return
        if (applied?.status === 'deferred' || applied?.deferred === true) {
          host.notify({ kind: 'info', message: copy.nextTurn })
          return
        }
        catalog = await readCatalog(target, true)
        if (!isCurrentTarget(target)) return
      }
      if (!matches(catalog) || (effort && catalog.effort !== effort)) {
        warn(matches(catalog) ? copy.effortUnconfirmed : copy.switchUnconfirmed)
        return
      }
      haptic('tap')
      host.notify({ kind: 'success', message: copy.switched([shortModel(row.model), copy.levels[effort]].filter(Boolean).join(' · ')) })
    } catch {
      if (isCurrentTarget(target)) {
        warn(checkingEffort ? copy.effortUnconfirmed : commandReturned ? copy.switchUnconfirmed : copy.switchFailed)
      }
    } finally {
      switchInFlight = false
      setBusy('')
    }
  }

  return jsx(Dialog, {
    onOpenChange,
    open,
    children: jsxs(DialogContent, {
      'aria-describedby': undefined,
      lang: language,
      dir: 'ltr',
      showCloseButton: false,
      bodyClassName: 'gap-2',
      children: [
        jsxs(DialogHeader, {
          className: 'flex-row items-start justify-between gap-2 text-left',
          children: [
            jsxs('div', {
              className: 'min-w-0',
              children: [
                jsx(DialogTitle, { children: copy.title }),
                current.model && current.sessionId === sessionId ? jsx('p', {
                  className: cn('truncate text-xs', MUTED),
                  title: [current.model, current.provider, copy.levels[current.effort]].filter(Boolean).join(' · '),
                  children: copy.current([current.model, current.provider, copy.levels[current.effort]].filter(Boolean).join(' · '))
                }) : null
              ]
            }),
            jsxs('div', {
              className: 'flex shrink-0 items-center gap-1',
              children: [
                jsx(ChipDisplayMenu, { copy, display, onToggle: onDisplayToggle }),
                jsx(Tip, {
                  label: copy.language,
                  children: jsx(Button, {
                    'aria-label': copy.language,
                    size: 'icon-sm',
                    variant: 'outline',
                    type: 'button',
                    onClick: onLanguageChange,
                    children: jsx(LanguageIcon, {})
                  })
                }),
                jsx(Button, {
                  'aria-label': copy.close,
                  size: 'icon-sm',
                  variant: 'ghost',
                  type: 'button',
                  onClick: () => onOpenChange(false),
                  children: jsx(Codicon, { name: 'close', size: '1rem' })
                })
              ]
            })
          ]
        }),
        jsxs('div', {
          className: 'flex flex-wrap items-center gap-2',
          children: [
            jsx(Input, {
              'aria-label': copy.search,
              autoFocus: true,
              className: 'flex-1',
              style: { minWidth: '7rem' },
              placeholder: `${copy.search}…`,
              value: query,
              onChange: event => setQuery(event.target.value)
            }),
            jsxs('div', {
              className: 'flex shrink-0 items-center gap-1',
              children: [
                jsxs(Select, {
                  value: sortField,
                  onValueChange: field => updateSort(field, sortDescending),
                  children: [
                    jsx(SelectTrigger, {
                      'aria-label': copy.sort,
                      className: 'w-auto shrink-0',
                      size: 'sm',
                      children: jsx(SelectValue, {})
                    }),
                    jsx(SelectContent, {
                      align: 'end',
                      children: sortFields.map(field => jsx(SelectItem, {
                        value: field,
                        children: copy.sortOptions[field]
                      }, field))
                    })
                  ]
                }),
                jsx(Button, {
                  'aria-label': directionLabel,
                  title: directionLabel,
                  size: 'icon-sm',
                  variant: 'outline',
                  disabled: sortField === 'original',
                  type: 'button',
                  onClick: () => updateSort(sortField, !sortDescending),
                  children: jsx(Codicon, { name: sortDescending ? 'arrow-down' : 'arrow-up', size: '0.875rem' })
                })
              ]
            }),
            jsx(Button, {
              size: 'sm',
              variant: 'ghost',
              type: 'button',
              onClick: () => setOnlyVisible(value => !value),
              children: onlyVisible ? copy.showAll : copy.showEnabled
            })
          ]
        }),
        pending
          ? jsxs('div', {
              className: 'grid gap-2 rounded-md border border-(--ui-stroke-secondary) p-2',
              children: [
                jsx('p', {
                  className: 'whitespace-pre-line text-xs text-(--ui-text-secondary)',
                  children: pending.message || copy.confirmation(pending.model, pending.name)
                }),
                jsxs('div', {
                  className: 'flex justify-end gap-2',
                  children: [
                    jsx(Button, {
                      size: 'sm',
                      variant: 'ghost',
                      onClick: () => setPending(null),
                      children: copy.cancel
                    }),
                    jsx(Button, {
                      size: 'sm',
                      onClick: () => void runSwitch(pending, true),
                      children: copy.switchAnyway
                    })
                  ]
                })
              ]
            })
          : null,
        jsx('div', {
          className: 'max-h-[52vh] overflow-auto rounded-md border border-(--ui-stroke-secondary) p-1',
          style: { containerType: 'inline-size', containerName: 'model-quick-switch-list' },
          'aria-busy': loading,
          children: loadFailed
            ? jsxs('div', {
                className: 'flex flex-wrap items-center gap-2 p-2',
                children: [
                  jsx('span', { className: cn('text-xs', MUTED), role: 'alert', children: copy.loadFailed }),
                  jsx(Button, { size: 'xs', variant: 'ghost', onClick: () => void refresh(), children: copy.retry })
                ]
              })
            : loading
              ? jsx('p', { className: cn('p-2 text-xs', MUTED), role: 'status', children: copy.loading })
              : rows.length === 0
                ? jsx('p', {
                    className: cn('p-2 text-xs', MUTED),
                    children: query.trim() ? copy.noMatches : onlyVisible ? copy.noEnabled : copy.noModels
                  })
                : rows.map(row =>
                    jsx(
                      Row,
                      {
                        busy,
                        copy,
                        onEffort: level => saveEffort(row, level),
                        onPin: () => void togglePin(row.key),
                        onSwitch: () => void runSwitch(row, false),
                        pinned: pins.includes(row.key),
                        preset: rowPreset(row, overrides, hermesPresets),
                        row
                      },
                      row.key
                    )
                  )
        }),
        jsx('style', { children: ROW_LAYOUT_CSS }),
        jsx('p', { className: cn('text-xs leading-relaxed', MUTED), children: copy.modelDisplayNote })
      ]
    })
  })
}

function QuickSwitch({ chipDisplay, ctx, languageOverride, state }) {
  const open = useValue(state)
  const override = useValue(languageOverride)
  const display = useValue(chipDisplay)
  const { locale } = useI18n()
  const language = resolveLanguage(override, locale)
  const copy = copyByLanguage[language]

  const toggleLanguage = () => {
    const next = resolveLanguage(languageOverride.get(), locale) === 'en' ? 'zh-Hant' : 'en'

    languageOverride.set(next)
    try {
      ctx.storage.set(LANGUAGE_KEY, next)
      if (ctx.storage.get(LANGUAGE_KEY) !== next) {
        host.notify({ kind: 'error', message: copyByLanguage[next].languageNotSaved })
      }
    } catch {
      host.notify({ kind: 'error', message: copyByLanguage[next].languageNotSaved })
    }
  }

  const toggleChipDisplay = field => {
    const previous = chipDisplay.get()
    const next = { ...previous, [field]: !previous[field] }
    chipDisplay.set(next)
    try {
      ctx.storage.set(CHIP_DISPLAY_KEY, next)
      const saved = asRecord(ctx.storage.get(CHIP_DISPLAY_KEY))
      if (saved.model === next.model && saved.provider === next.provider) return
    } catch {
      // Keep the change in this window even if it cannot be saved.
    }
    host.notify({ kind: 'error', message: copy.chipDisplayNotSaved })
  }

  return jsxs(Fragment, {
    children: [
      jsx(Chip, { copy, display, language, onOpen: () => state.set(true) }),
      jsx(Switcher, {
        copy,
        ctx,
        display,
        language,
        open,
        onDisplayToggle: toggleChipDisplay,
        onLanguageChange: toggleLanguage,
        onOpenChange: value => state.set(Boolean(value))
      })
    ]
  })
}

export default {
  id: ID,
  name: 'Model Quick Switch',
  register(ctx) {
    const state = atom(false)
    const languageOverride = atom(ctx.storage.get(LANGUAGE_KEY))
    const chipDisplay = atom(readChipDisplay(ctx.storage))
    let lastRefresh = 0

    // session.info 是後端在切換落地後推的事件；用它維持權威值。
    const off = host.onEvent('session.info', event => {
      const now = Date.now()

      if (switchInFlight || (event?.session_id && event.session_id !== readSessionId()) || now - lastRefresh < 1500) {
        return
      }

      lastRefresh = now
      void readCatalog(requestTarget(), state.get()).catch(() => undefined)
    })

    void readCatalog().catch(() => undefined)

    ctx.register({
      id: 'chip',
      area: 'statusBar.right',
      order: 60,
      render: () => jsx(QuickSwitch, { chipDisplay, ctx, languageOverride, state })
    })

    ctx.register({
      id: 'palette',
      area: PALETTE_AREA,
      data: {
        id: 'modelQuickSwitch.open',
        get label() {
          return copyByLanguage[resolveLanguage(languageOverride.get())].title
        },
        keywords: ['model', 'switch', 'models', '模型', '切換'],
        run: () => state.set(true)
      }
    })

    return () => off()
  }
}
