import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import Busboy from 'busboy'
import { HOUSE_LIMITS, mimeOf, safeFileName } from '../../../../shared/utils/house'
import { addNotePicture, canEdit, hasRoom, houseFolder, isWritten } from '../../../utils/house'
import { isLocal } from '../../../utils/http'
import { allow } from '../../../utils/rate'

const PICTURES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/heif'])

// Add a picture to a written note. One picture per request; HEIC becomes JPEG, since
// browsers do not show it. The editor then puts its address into the note.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  if (!canEdit(id, getRequestHeader(event, 'x-library-token') ?? '', isLocal(event))) {
    throw createError({ statusCode: 403, statusMessage: 'Only the device that wrote this can change it' })
  }
  if (!isWritten(id)) throw createError({ statusCode: 400, statusMessage: 'Pictures go into notes written here' })
  if (!allow(`pictures:${getRequestIP(event) ?? 'unknown'}`, 120, 3_600_000)) {
    throw createError({ statusCode: 429, statusMessage: 'That is a lot of pictures for one hour. Try again later.' })
  }
  if (!(await hasRoom())) throw createError({ statusCode: 507, statusMessage: 'The library\'s disk is nearly full.' })

  const dir = houseFolder(id)
  let saved: { name: string, mime: string, path: string } | null = null
  let problem = ''
  const writes: Promise<void>[] = []
  try {
    await new Promise<void>((resolve, reject) => {
      const bb = Busboy({ headers: event.node.req.headers, defParamCharset: 'utf8', limits: { files: 1, fileSize: HOUSE_LIMITS.imageBytes, fields: 0 } })
      bb.on('file', (_name, stream, info) => {
        const name = safeFileName(info.filename || 'picture')
        const mime = mimeOf(name, info.mimeType)
        if (!PICTURES.has(mime)) {
          problem = 'That is not a picture the library can show.'
          stream.resume()
          return
        }
        saved = { name, mime, path: `picture-${randomUUID().slice(0, 8)}-${name}` }
        stream.on('limit', () => {
          problem = 'That picture is larger than 50 MB.'
        })
        writes.push(pipeline(stream, createWriteStream(join(dir, saved.path))))
      })
      bb.on('error', reject)
      bb.on('close', resolve)
      event.node.req.on('aborted', () => reject(new Error('aborted')))
      event.node.req.pipe(bb)
    })
    await Promise.all(writes)
  } catch {
    problem ||= 'The picture did not finish uploading. Try again.'
  }
  const file = saved as { name: string, mime: string, path: string } | null
  if (problem || !file) {
    if (file) await rm(join(dir, file.path), { force: true })
    throw createError({ statusCode: problem.includes('50 MB') ? 413 : 400, statusMessage: problem || 'Choose a picture.' })
  }

  if (file.mime === 'image/heic' || file.mime === 'image/heif') {
    const jpg = file.path.replace(/\.[^.]+$/, '') + '.jpg'
    try {
      await promisify(execFile)('heif-convert', ['-q', '90', join(dir, file.path), join(dir, jpg)], { timeout: 120_000 })
    } catch {
      await rm(join(dir, file.path), { force: true })
      throw createError({ statusCode: 400, statusMessage: 'That HEIC picture could not be converted.' })
    }
    await rm(join(dir, file.path), { force: true })
    Object.assign(file, { path: jpg, name: file.name.replace(/\.[^.]+$/, '') + '.jpg', mime: 'image/jpeg' })
  }
  const size = (await stat(join(dir, file.path))).size
  return addNotePicture(id, { ...file, size })
})
