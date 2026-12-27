/** Times and results of a watched item, as the rail words them. */
import { i18nT } from '../host/i18n'
import { watchStatusLabel } from '../i18nKeys'
import { TERMINAL_STATUSES, type WatchItem } from '../shared/watchlistTypes'

const MINUTE = 60_000

export const isFinished = (item: WatchItem) => TERMINAL_STATUSES.includes(item.status)

/** A reminder or a meeting goes off at its time; the others are checked again and again. */
export const isTimed = (item: WatchItem) => item.kind === 'reminder' || item.kind === 'meeting'

export function countdown(until: string, now: number): { text: string; overdue: boolean } {
  const left = new Date(until).getTime() - now
  if (left <= 0) return { text: i18nT('apps.mochi.watchPanel.overdue'), overdue: true }
  const mins = Math.ceil(left / MINUTE)
  const text = mins < 60
    ? i18nT('apps.mochi.watchPanel.countdown.mins', { mins })
    : i18nT('apps.mochi.watchPanel.countdown.hours', { hours: Math.floor(mins / 60), mins: mins % 60 })
  return { text, overdue: false }
}

export function ago(at: string, now: number): string {
  const mins = Math.floor((now - new Date(at).getTime()) / MINUTE)
  if (!(mins >= 1)) return i18nT('apps.mochi.relativeTime.just_now')
  if (mins < 60) return i18nT('apps.mochi.relativeTime.minutes', { count: mins })
  const hours = Math.floor(mins / 60)
  if (hours < 24) return i18nT('apps.mochi.relativeTime.hours', { count: hours })
  return i18nT('apps.mochi.relativeTime.days', { count: Math.floor(hours / 24) })
}

export function statusLine(item: WatchItem): string {
  const status = watchStatusLabel(item.status)
  return item.lastResult ? `${status} \u2014 ${item.lastResult}` : status
}
