/** What Mochi remembers of the time spent together. */
import type { FC } from 'react'
import {
  BookOpen,
  Brain,
  Camera,
  Clock,
  EyeOff,
  Flame,
  type LucideIcon,
  MessageCircle,
  Moon,
  MousePointer,
  PawPrint,
  Smile,
  Sun,
} from 'lucide-react'
import { fmtNumber } from '@kirocrew/app-sdk'
import type { CompanionStats } from '../api'
import { fmtPercent } from '../host/format'
import { i18nT } from '../host/i18n'
import { moodLabel } from '../i18nKeys'
import { formatCompanionTime, formatDate, formatThinkingTime, getTopMoods, shouldShowStat } from '../shared/statsFormatters'
import { Section } from './fields'

const MOOD_COLORS: Record<string, string> = {
  happy: '#f0abfc',
  curious: '#93c5fd',
  sleepy: '#c4b5fd',
  busy: '#fbbf24',
  scared: '#fca5a5',
  neutral: '#a1a1aa',
}

function moodColor(mood: string): string {
  return MOOD_COLORS[mood] ?? 'var(--accent)'
}

export const MemoriesSection: FC<{
  stats: CompanionStats | null
  petName: string
}> = ({ stats, petName }) => {
  if (!stats) return null

  const totalMessages = stats.messages.sent + stats.messages.received
  const topMoods = getTopMoods(stats.moods, Infinity)

  const rows: Array<{ Icon: LucideIcon; text: string }> = []

  if (shouldShowStat(stats.companionSeconds)) {
    let text = i18nT('apps.mochi.stats.companion_days', { time: formatCompanionTime(stats.companionSeconds) })
    if (shouldShowStat(stats.streak)) {
      text += ' ' + i18nT('apps.mochi.stats.streak', { streak: fmtNumber(stats.streak) })
    }
    rows.push({ Icon: Clock, text })
  }

  if (shouldShowStat(totalMessages)) {
    rows.push({
      Icon: MessageCircle,
      text: i18nT('apps.mochi.stats.messages', {
        total: fmtNumber(totalMessages),
        sent: fmtNumber(stats.messages.sent),
        received: fmtNumber(stats.messages.received),
        name: petName,
      }),
    })
  }

  if (shouldShowStat(stats.walkSteps)) {
    rows.push({ Icon: PawPrint, text: i18nT('apps.mochi.stats.walks', { count: stats.walkSteps, n: fmtNumber(stats.walkSteps) }) })
  }

  if (shouldShowStat(stats.screenshots)) {
    rows.push({ Icon: Camera, text: i18nT('apps.mochi.stats.screenshots', { count: stats.screenshots, n: fmtNumber(stats.screenshots) }) })
  }

  if (shouldShowStat(stats.peeks)) {
    rows.push({ Icon: EyeOff, text: i18nT('apps.mochi.stats.peeks', { count: stats.peeks, n: fmtNumber(stats.peeks) }) })
  }

  if (shouldShowStat(stats.drags)) {
    rows.push({ Icon: MousePointer, text: i18nT('apps.mochi.stats.drags', { count: stats.drags, n: fmtNumber(stats.drags) }) })
  }

  if (shouldShowStat(stats.thinkingSeconds)) {
    rows.push({ Icon: Brain, text: formatThinkingTime(stats.thinkingSeconds) })
  }

  if (shouldShowStat(stats.latestActiveTime)) {
    rows.push({ Icon: Moon, text: i18nT('apps.mochi.stats.latest_time', { time: stats.latestActiveTime }) })
  }

  if (shouldShowStat(stats.earliestActiveTime)) {
    rows.push({ Icon: Sun, text: i18nT('apps.mochi.stats.earliest_time', { time: stats.earliestActiveTime }) })
  }

  if (shouldShowStat(stats.busiestDay.messages)) {
    rows.push({
      Icon: Flame,
      text: i18nT('apps.mochi.stats.busiest_day', {
        date: formatDate(stats.busiestDay.date),
        count: stats.busiestDay.messages,
        n: fmtNumber(stats.busiestDay.messages),
      }),
    })
  }

  if (shouldShowStat(stats.longestChat)) {
    rows.push({ Icon: MessageCircle, text: i18nT('apps.mochi.stats.longest_chat', { count: stats.longestChat, n: fmtNumber(stats.longestChat) }) })
  }

  const isFirstUse = rows.length <= 1 && topMoods.length === 0

  if (rows.length === 0 && topMoods.length === 0) return null

  return (
    <Section title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><BookOpen size={13} /> {i18nT('apps.mochi.stats.title')}</span>}>
      <div style={{
        background: 'var(--bg-input)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}>
        {rows.map((row, i) => (
          <div key={i} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '3px 4px',
            borderRadius: 6,
            transition: 'background 150ms',
          }}>
            <span style={{ flexShrink: 0, width: 20, display: 'flex', justifyContent: 'center', color: 'var(--text-muted)' }}><row.Icon size={13} /></span>
            <span style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.4 }}>{row.text}</span>
          </div>
        ))}

        {topMoods.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '3px 4px',
            borderRadius: 6,
          }}>
            <span style={{ flexShrink: 0, width: 20, display: 'flex', justifyContent: 'center', color: 'var(--text-muted)' }}><Smile size={13} /></span>
            <span style={{ fontSize: 12, color: 'var(--text)', marginRight: 4, flexShrink: 0, whiteSpace: 'nowrap' }}>{i18nT('apps.mochi.stats.mood_top')}:</span>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {topMoods.map((m) => {
                const label = moodLabel(m.mood)
                return (
                  <span key={m.mood} style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: '1px 8px',
                    borderRadius: 10,
                    fontSize: 11,
                    fontWeight: 500,
                    background: `${moodColor(m.mood)}22`,
                    border: `1px solid ${moodColor(m.mood)}44`,
                    color: 'var(--text)',
                  }}>
                    {label} {fmtPercent(m.percent / 100)}
                  </span>
                )
              })}
            </div>
          </div>
        )}

        {isFirstUse && (
          <div style={{
            padding: '4px 8px',
            fontSize: 11,
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            textAlign: 'center',
          }}>
            {i18nT('apps.mochi.stats.first_use', { name: petName })}
          </div>
        )}
      </div>
    </Section>
  )
}
