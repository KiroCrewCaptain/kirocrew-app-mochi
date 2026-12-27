/**
 * Catches a render error in a Mochi window, logs it, and offers to load the
 * content again in place of an empty window.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { PawPrint } from 'lucide-react'
import { i18nT } from './host/i18n'
interface Props {
  children: ReactNode
}

interface State {
  /** Raised on retry, so the content mounts again from nothing. */
  attempt: number
  error: Error | null
}

function Fallback({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 24,
        textAlign: 'center',
        background: 'var(--bg, #16161e)',
        color: 'var(--text, #e6e6ef)',
      }}
    >
      <div style={{ color: 'var(--text-muted, #9a9aa8)' }} aria-hidden="true">
        <PawPrint size={22} />
      </div>
      <div style={{ fontWeight: 600 }}>{i18nT('apps.mochi.error.panel_title')}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted, #9a9aa8)', maxWidth: 260 }}>
        {i18nT('apps.mochi.error.panel_body')}
      </div>
      <button
        onClick={onRetry}
        style={{
          marginTop: 4,
          background: 'var(--accent, #7c6cff)',
          color: 'var(--accent-text, #fff)',
          border: 'none',
          borderRadius: 6,
          padding: '5px 14px',
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        {i18nT('apps.mochi.error.panel_retry')}
      </button>
    </div>
  )
}

export class PanelErrorBoundary extends Component<Props, State> {
  state: State = { attempt: 0, error: null }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[mochi] panel render crashed:', error, info.componentStack)
  }

  private handleRetry = (): void => {
    this.setState((s) => ({ attempt: s.attempt + 1, error: null }))
  }

  render(): ReactNode {
    if (this.state.error) {
      return <Fallback onRetry={this.handleRetry} />
    }
    return <div key={this.state.attempt} style={{ display: 'contents' }}>{this.props.children}</div>
  }
}
