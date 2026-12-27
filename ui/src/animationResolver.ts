/** Raw SVG text as a data URI for `<img src>`, without its XML declaration. */
export function toDataUri(raw: string): string {
  return `data:image/svg+xml,${encodeURIComponent(raw.replace(/<\?xml[^?]*\?>\s*/, ''))}`
}
