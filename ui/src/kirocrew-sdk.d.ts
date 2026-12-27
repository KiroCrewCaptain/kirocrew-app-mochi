/**
 * Types for the two host modules this bundle imports. They are not on npm: the
 * dashboard's import map serves them at runtime (`/vendor/*.mjs`), so only the
 * names this app uses are declared, with the shapes the App Kit documents.
 * Component props are declared as loosely as the call sites need: the host owns
 * the components, and a prop it does not know is ignored at runtime.
 *
 * A name a host added at App Kit level 1 is typed `| undefined` here. That keeps
 * every use of it behind a feature check (`host/Select.tsx`): an older host's
 * module has no such export, and a NAMED import of a missing export fails the
 * whole bundle at link time, so those names are read off a namespace import.
 */

declare module '@kirocrew/app-sdk' {
  export interface AppApi {
    raw(path: string, init?: RequestInit): Promise<Response>
    request<T = unknown>(path: string, init?: RequestInit): Promise<T>
    get<T = unknown>(path: string, init?: RequestInit): Promise<T>
    post<T = unknown>(path: string, body?: unknown, init?: RequestInit): Promise<T>
    put<T = unknown>(path: string, body?: unknown, init?: RequestInit): Promise<T>
    del<T = unknown>(path: string, init?: RequestInit): Promise<T>
  }

  /** A scoped non-2xx: `body` is the raw response text. */
  export interface AppApiError extends Error {
    readonly status: number
    readonly body: string
  }

  export interface ChatLaunchOptions {
    agent?: string
    message?: string
    slotKey?: string
    autoSend?: boolean
    /** Level 1. An older host ignores it and opens a plain new chat. */
    memoryMode?: 'persistent' | 'incognito' | 'temporary'
    /** Level 1. An older host ignores it. */
    sessionFolder?: false
  }

  export interface ImeGuard {
    /** True while an IME composition owns this key press. */
    isComposing(e: import('react').KeyboardEvent): boolean
    /** Spread onto an input that handles its own keys: resets the latch on focus and blur. */
    bindComposition<E extends HTMLElement = HTMLInputElement>(opts?: {
      onFocus?: (e: import('react').FocusEvent<E>) => void
      onBlur?: (e: import('react').FocusEvent<E>) => void
    }): Pick<import('react').HTMLAttributes<E>, 'onFocus' | 'onBlur' | 'onCompositionStart' | 'onCompositionEnd'>
    /** Spread onto an input: Enter calls `onEnter` unless an IME composition owns the key. */
    bindEnter<E extends HTMLElement = HTMLInputElement>(opts: {
      onEnter?: () => void
      onEscape?: () => void
      onFocus?: (e: import('react').FocusEvent<E>) => void
      onBlur?: (e: import('react').FocusEvent<E>) => void
    }): Pick<
      import('react').HTMLAttributes<E>,
      'onKeyDown' | 'onCompositionStart' | 'onCompositionEnd' | 'onFocus' | 'onBlur'
    >
  }

  export type NumberOptions = Omit<Intl.NumberFormatOptions, 'localeMatcher'>
  export type DateOptions = Omit<Intl.DateTimeFormatOptions, 'localeMatcher'>

  export function useAppApi(): AppApi
  /** What this app's backend published. A host below level 124 never calls it. */
  export function useAppEvents(event: string, callback: (data: unknown) => void): void
  export function useChatLauncher(): {
    openChat: (opts?: ChatLaunchOptions) => void
    /** Level 10. Create, or open again, a chat `permissions.chatLaunch` names; the answer is its key. */
    createChat?: (opts: { slotKey: string; agent: string }) => Promise<string>
    /** Level 121. The dashboard asks the person, and deletes the chat on their yes. */
    requestDelete?: (opts: { slotKey: string }) => Promise<'deleted' | 'kept'>
  }

  /** What a `ChatPanel` shows (level 45). */
  export type ChatPanelStatus =
    | { state: 'opening' }
    | { state: 'shown'; mids: string[] }
    | { state: 'failed'; error: string }
    | { state: 'gone' }

  /** `failed`: the last turn ended without a reply. */
  export type ChatActivity = 'idle' | 'running' | 'approval' | 'question' | 'failed'
  /** What a chat `permissions.chatLaunch` names is doing. Level 125: look for it first. */
  export function useChatActivity(slotKey: string): ChatActivity

  /** The dashboard's own chat. */
  export const ChatPanel: import('react').ComponentType<{
    slotKey: string
    conversationOnly?: boolean
    onStatus?: (status: ChatPanelStatus) => void
    /** Level 122. Puts files into the composer; `null` while the chat is not on screen. */
    attachRef?: { current: ((files: readonly File[]) => void) | null }
  }>
  export function useImeGuard(): ImeGuard
  export function useLanguageGeneration(): number
  export function activeLocale(): string
  export function fmtNumber(value: number, options?: NumberOptions): string
  export function fmtDate(value: Date | number | string | null | undefined, options?: DateOptions): string
  export function fmtTime(value: Date | number | string | null | undefined, options?: DateOptions): string
  export function fmtDateTime(value: Date | number | string, options?: DateOptions): string
  export function compareText(a: string, b: string): number

  // Level 1 (feature-detect before use).
  export const APP_SDK_LEVEL: number | undefined
}

declare module '@kirocrew/app-sdk/ui' {
  import type {
    ButtonHTMLAttributes,
    ComponentType,
    ForwardRefExoticComponent,
    HTMLAttributes,
    InputHTMLAttributes,
    ReactNode,
    RefAttributes,
  } from 'react'

  type Loose = { className?: string; children?: ReactNode; [prop: string]: unknown }

  export const Btn: ForwardRefExoticComponent<
    ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean; primary?: boolean } & RefAttributes<HTMLButtonElement>
  >
  export const SendBtn: ForwardRefExoticComponent<
    ButtonHTMLAttributes<HTMLButtonElement> & RefAttributes<HTMLButtonElement>
  >
  export const Input: ForwardRefExoticComponent<
    InputHTMLAttributes<HTMLInputElement> & RefAttributes<HTMLInputElement>
  >
  export const Badge: ComponentType<{ variant?: string } & Loose>
  export const Card: ComponentType<HTMLAttributes<HTMLDivElement> & Loose>
  export const CardTitle: ComponentType<Loose>
  export const ContentSkeleton: ComponentType<Loose & { rows?: number }>
  export const StatCard: ComponentType<Loose>
  export const EmptyState: ComponentType<{
    icon: ReactNode
    title: string
    subtitle?: string
    action?: ReactNode
  } & Loose>
  export const PageHeader: ComponentType<{ title: ReactNode; subtitle?: string; actions?: ReactNode } & Loose>
  /** The dashboard's own Markdown, with its rules for links, pictures and raw HTML. */
  export const MarkdownRenderer: ComponentType<{ content: string }>
  export const Clickable: ComponentType<HTMLAttributes<HTMLElement> & Loose>
  export const InfoTip: ComponentType<{ text: string } & Loose>
  export const ErrorNotice: ComponentType<{
    message?: string | null
    className?: string
    title?: string
    onDismiss?: () => void
    askAgent?: boolean
  } & Loose>
  export const Modal: ComponentType<{
    open: boolean
    onClose: () => void
    title?: ReactNode
    maxWidth?: number
    footer?: ReactNode
    children?: ReactNode
  }>

  export interface SelectProps {
    options: string[]
    optionLabels?: string[]
    value: string
    onChange: (value: string) => void
    clearLabel?: string
    disabled?: boolean
    'aria-label'?: string
    title?: string
    className?: string
  }

  // Level 1 (read through hostSdk.ts only).
  export const Select: ComponentType<SelectProps> | undefined
  export const guideCaution: Readonly<Record<string, string>> | undefined
}

declare module '*.css?inline' {
  const css: string
  export default css
}

declare module '*.css?raw' {
  const css: string
  export default css
}

declare module '*.svg' {
  const url: string
  export default url
}
