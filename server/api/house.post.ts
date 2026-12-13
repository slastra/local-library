import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import Busboy from 'busboy'
import { HOUSE_LIMITS, mimeOf, safeFileName, titleFromName } from '../../shared/utils/house'
import type { SavedFile } from '../utils/house'
import { createItem, hasRoom, houseFolder, processItem } from '../utils/house'
import { publishHouse } from '../utils/hub'
import { getPerson } from '../utils/people'
import { allow } from '../utils/rate'

// Add something to the House shelf: a few files with a title and a note. Anyone on the
// library's networks may, so the files are capped in number and size, each device is held
// to a number an hour, and nothing is taken when the disk is nearly full. Files stream
// straight to disk; their text is read afterwards.
export default defineEventHandler(async (event) => {
  if (!allow(`house:${getRequestIP(event) ?? 'unknown'}`, HOUSE_LIMITS.perHour, 3_600_000)) {
    throw createError({ statusCode: 429, statusMessage: 'That is a lot for one hour. Try again a little later.' })
  }
  if (!(await hasRoom())) throw createError({ statusCode: 507, statusMessage: 'The library\'s disk is nearly full, so nothing more can be added.' })

  const id = randomUUID()
  const dir = houseFolder(id)
  await mkdir(dir, { recursive: true })
  const fields: Record<string, string> = {}
  const files: SavedFile[] = []
  const writes: Promise<void>[] = []
  let problem = ''

  try {
    await new Promise<void>((resolve, reject) => {
      const bb = Busboy({
        headers: event.node.req.headers,
        defParamCharset: 'utf8',
        limits: { files: HOUSE_LIMITS.files, fileSize: HOUSE_LIMITS.fileBytes, fields: 10, fieldSize: HOUSE_LIMITS.noteChars * 4 }
      })
      bb.on('field', (name, value) => {
        fields[name] = value
      })
      bb.on('file', (_name, stream, info) => {
        if (!info.filename) {
          stream.resume()
          return
        }
        const name = safeFileName(info.filename)
        const file: SavedFile = { name, mime: mimeOf(name, info.mimeType), size: 0, path: `${files.length}-${name}` }
        files.push(file)
        stream.on('data', (chunk: Buffer) => {
          file.size += chunk.length
        })
        stream.on('limit', () => {
          problem = `${name} is larger than 1 GB.`
        })
        writes.push(pipeline(stream, createWriteStream(join(dir, file.path))))
      })
      bb.on('filesLimit', () => {
        problem = `Add at most ${HOUSE_LIMITS.files} files at a time.`
      })
      bb.on('error', reject)
      bb.on('close', resolve)
      event.node.req.on('aborted', () => reject(new Error('aborted')))
      event.node.req.pipe(bb)
    })
    await Promise.all(writes)
  } catch {
    await rm(dir, { recursive: true, force: true })
    throw createError({ statusCode: 400, statusMessage: 'The upload did not finish. Try again.' })
  }

  const kept = files.filter(f => f.size > 0)
  if (problem || !kept.length) {
    await rm(dir, { recursive: true, force: true })
    throw createError({ statusCode: problem.includes('1 GB') ? 413 : 400, statusMessage: problem || 'Choose at least one file.' })
  }

  const person = getPerson(fields.personId)
  createItem(id, {
    title: fields.title?.trim() || titleFromName(kept[0]!.name),
    note: fields.note ?? '',
    shelf: fields.shelf ?? '',
    asker: person?.name ?? '',
    personId: person?.id ?? null,
    token: fields.token ?? ''
  }, kept)
  publishHouse()
  void processItem(id).then(publishHouse, e => console.warn('house: processing failed', id, e))
  return { id }
})
