import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { isInline } from '../../../../shared/utils/house'
import { getFile } from '../../../utils/house'

// A file from the House shelf. Anyone can add files, so they are served carefully: only
// pictures, PDFs, audio, video and plain text show in the page; anything else (web pages,
// SVG, programs) is a download, and no file may run scripts. Ranges let audio and video seek.
export default defineEventHandler(async (event) => {
  const f = getFile(getRouterParam(event, 'id') ?? '', getRouterParam(event, 'file') ?? '')
  if (!f) throw createError({ statusCode: 404 })
  const size = await stat(f.abs).then(s => s.size, () => -1)
  if (size < 0) throw createError({ statusCode: 404 })

  const inline = isInline(f.mime)
  const type = !inline ? 'application/octet-stream' : f.mime.startsWith('text/') ? 'text/plain; charset=utf-8' : f.mime
  setResponseHeaders(event, {
    'Content-Type': type,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': `default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'${f.mime === 'application/pdf' ? '' : '; sandbox'}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=86400'
  })

  const range = getRequestHeader(event, 'range')?.match(/^bytes=(\d*)-(\d*)$/)
  if (range && size > 0) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2])
    let end = range[1] && range[2] ? Number(range[2]) : size - 1
    if (!range[1] && !range[2]) start = 0
    end = Math.min(end, size - 1)
    if (start < 0 || start > end || start >= size) {
      setResponseHeader(event, 'Content-Range', `bytes */${size}`)
      throw createError({ statusCode: 416 })
    }
    setResponseStatus(event, 206)
    setResponseHeaders(event, { 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) })
    return sendStream(event, createReadStream(f.abs, { start, end }))
  }
  setResponseHeader(event, 'Content-Length', size)
  return sendStream(event, createReadStream(f.abs))
})
