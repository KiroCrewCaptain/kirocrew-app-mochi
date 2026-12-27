/** The controls the Settings window's sections are built from. */
import { useId, type FC, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export const Section: FC<{ title: ReactNode; children: ReactNode }> = ({ title, children }) => (
  <div style={{ marginBottom: 16 }}>
    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>{title}</div>
    {children}
  </div>
)

const inputStyle = {
  width: '100%', background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 6,
  padding: '5px 8px', color: 'var(--text)', fontSize: 12, outline: 'none',
}

/** A caption and its description over the control it names. */
const Captioned: FC<{ label: string; desc: string; children: (labelId: string) => ReactNode }> = ({ label, desc, children }) => {
  const labelId = useId()
  return (
    <div style={{ marginBottom: 8 }}>
      <div id={labelId} style={{ fontSize: 12, color: 'var(--text)', marginBottom: 1 }}>{label}</div>
      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 3 }}>{desc}</div>
      {children(labelId)}
    </div>
  )
}

export const Field: FC<{ label: string; desc: string; value: string; onChange: (v: string) => void }> = ({ label, desc, value, onChange }) => (
  <Captioned label={label} desc={desc}>
    {(labelId) => <input value={value} onChange={(e) => onChange(e.target.value)} aria-labelledby={labelId} style={inputStyle} />}
  </Captioned>
)

export const SelectField: FC<{
  label: string
  desc: string
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}> = ({ label, desc, value, options, onChange }) => (
  <Captioned label={label} desc={desc}>
    {(labelId) => (
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-labelledby={labelId} style={inputStyle}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )}
  </Captioned>
)

export const Toggle: FC<{ label: string; desc: string; value: boolean; onChange: (v: boolean) => void }> = ({ label, desc, value, onChange }) => {
  const labelId = useId()
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8, gap: 12 }}>
      <div>
        <span id={labelId} style={{ fontSize: 12 }}>{label}</span>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>{desc}</div>
      </div>
      <div role="switch" aria-checked={value} tabIndex={0} aria-labelledby={labelId}
        onClick={() => onChange(!value)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(!value) } }}
        style={{
          width: 36, height: 20, borderRadius: 10, cursor: 'pointer', flexShrink: 0,
          background: value ? 'var(--accent)' : 'var(--bg-input)',
          border: value ? 'none' : '1px solid var(--border)',
          position: 'relative', transition: 'background 200ms',
        }}>
        <div style={{
          width: 16, height: 16, borderRadius: '50%', background: 'white',
          position: 'absolute', top: 2, left: value ? 18 : 2, transition: 'left 200ms',
        }} />
      </div>
    </div>
  )
}

export const MiniToggle: FC<{ on: boolean; onChange: (v: boolean) => void; label: string }> = ({ on, onChange, label }) => (
  <div role="switch" aria-checked={on} tabIndex={0}
    onClick={() => onChange(!on)}
    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(!on) } }}
    style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
    <div style={{
      width: 28, height: 16, borderRadius: 8, position: 'relative', transition: 'background 200ms',
      background: on ? 'var(--accent)' : 'var(--bg)',
      border: on ? 'none' : '1px solid var(--border)',
    }}>
      <div style={{
        width: 12, height: 12, borderRadius: '50%', background: 'white',
        position: 'absolute', top: 2, left: on ? 14 : 2, transition: 'left 200ms',
      }} />
    </div>
    <span style={{ fontSize: 11, color: 'var(--text)' }}>{label}</span>
  </div>
)

export interface Option<T extends string> { value: T; label: string; desc: string; Icon?: LucideIcon }

/** One choice out of a few, each with its description. */
export function OptionList<T extends string>({ value, options, onChange }: {
  value: T
  options: Option<T>[]
  onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {options.map((opt) => {
        const on = value === opt.value
        return (
          <div key={opt.value} role="radio" aria-checked={on} tabIndex={0}
            aria-labelledby={`${id}-${opt.value}`} aria-describedby={`${id}-${opt.value}-desc`}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onChange(opt.value) } }}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
              padding: '6px 8px', borderRadius: 6,
              background: on ? 'var(--accent-glow)' : 'transparent',
              border: on ? '1px solid var(--accent)' : '1px solid transparent',
            }}>
            <div style={{
              width: 14, height: 14, borderRadius: '50%', flexShrink: 0, marginTop: 1,
              border: on ? '4px solid var(--accent)' : '2px solid var(--border)',
              background: 'var(--bg)',
            }} />
            <div>
              <div id={`${id}-${opt.value}`} style={{
                display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text)', fontWeight: on ? 600 : 400,
              }}>{opt.Icon && <opt.Icon size={13} />} {opt.label}</div>
              <div id={`${id}-${opt.value}-desc`} style={{ fontSize: 10, color: 'var(--text-muted)' }}>{opt.desc}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Why something did not happen, where the person is looking. */
export const Alert: FC<{ children: ReactNode }> = ({ children }) => (
  <div role="alert" style={{ fontSize: 10, color: 'var(--danger)', marginBottom: 6, lineHeight: 1.4 }}>{children}</div>
)
