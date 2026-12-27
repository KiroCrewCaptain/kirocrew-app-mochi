/**
 * The picture's way from the snip window to the chat window. A bridge message is
 * too small for one, so it goes over a channel between Mochi's windows, which load
 * from one origin in one session. Nothing is written to a file on the way.
 *
 * The chat window may be closed: it asks for a picture when it opens. The snip
 * window keeps the picture until the chat has taken it. Any page of the dashboard's
 * origin in that session can hear the channel, as app pages can reach each other there.
 */
const CHANNEL = 'mochi:snip'

type Message = { ask: true } | { picture: Blob; id: number } | { took: number }

/** Give *picture* to the chat window. Returns what ends the offer. */
export function offerPicture(picture: Blob, onTaken: () => void): () => void {
  const channel = new BroadcastChannel(CHANNEL)
  const id = Date.now()
  const offer = () => channel.postMessage({ picture, id } satisfies Message)
  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    if ('ask' in data) offer()
    else if ('took' in data && data.took === id) {
      channel.close()
      onTaken()
    }
  }
  offer()
  return () => channel.close()
}

/** Hear each picture once; *attached* is called when the chat has it. Returns what ends it. */
export function takePictures(onPicture: (file: File, attached: () => void) => void): () => void {
  const channel = new BroadcastChannel(CHANNEL)
  let last = 0
  let took = 0
  const say = (message: Message) => channel.postMessage(message)
  channel.onmessage = ({ data }: MessageEvent<Message>) => {
    if (!('picture' in data)) return
    if (data.id === last) {
      if (took === last) say({ took })
      return
    }
    last = data.id
    onPicture(new File([data.picture], `snip-${data.id}.png`, { type: 'image/png' }), () => {
      took = data.id
      say({ took })
    })
  }
  say({ ask: true })
  return () => channel.close()
}
