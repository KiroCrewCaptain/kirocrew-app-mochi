/** What the pet tells the app's backend. A report that is lost must not disturb the pet. */
import { appFetch } from '../host/appFetch'

async function post(path: string, body: unknown): Promise<void> {
  const res = await appFetch(`/api/apps/mochi${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
}

const report = (path: string, body: unknown) => { post(path, body).catch(() => {}) }

/** The desktop app runs; *visible*: the pet can be seen. */
export const reportPresence = (visible: boolean) => report('/presence', { visible })
export const reportPeeking = (peeking: boolean) => report('/peeking', { peeking })
export const reportDrag = () => report('/stat', { kind: 'drag' })
export const reportScreenshot = () => report('/stat', { kind: 'screenshot' })
export const reportWalkDone = () => report('/walk-done', {})
export const reportWalked = (pixels: number) => { if (pixels > 0) report('/walk-distance', { pixels }) }

let lastTurnEvent: Promise<void> = Promise.resolve()
/** What the chat's turn does, in the order it happened: an end must not overtake its start. */
export function reportTurn(event: 'user_input' | 'tool_call' | 'task_complete' | 'error'): void {
  lastTurnEvent = lastTurnEvent.then(() => post('/pet-event', { event })).catch(() => {})
}

/** The display the pet is on, which only a page on it can see. Mochi asks for it before a move. */
export function reportDisplay(): void {
  const { availLeft = 0, availTop = 0, availWidth, availHeight } = window.screen as Screen & { availLeft?: number; availTop?: number }
  const display = {
    id: 1,
    index: 1,
    primary: window.screenX === 0 && window.screenY === 0,
    x: window.screenX,
    y: window.screenY,
    width: window.innerWidth,
    height: window.innerHeight,
    workArea: { x: availLeft, y: availTop, width: availWidth, height: availHeight },
  }
  report('/displays', { displays: [display], activeId: display.id })
}

/** Hold back what is not critical for *minutes*; 0 ends it. */
export const setQuiet = (minutes: number) => post('/quiet', { minutes })
