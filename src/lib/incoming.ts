// Books and links sent to TReader from other apps (Open with, Share, magnet links).
import { downloads } from './downloads.svelte'
import { incoming, readNativeFile, type IncomingItem } from './native'
import { nav } from './nav.svelte'
import { importAndReport } from './picker'
import { isNative } from './platform'
import { toast } from './toast.svelte'

export async function handleIncoming(items: IncomingItem[]) {
  const files: File[] = []
  for (const item of items) {
    if (item.kind === 'file') {
      try {
        files.push(await readNativeFile(item.path, item.name))
      } catch {
        toast.show(`Couldn't open ${item.name}.`)
      } finally {
        if (isNative) void incoming.remove({ path: item.path })
      }
    } else if (item.kind === 'link') {
      if (await downloads.add(item.url)) nav.go({ name: 'downloads' })
      else toast.show('That link is not a book or a magnet link.')
    } else {
      toast.show(item.message)
    }
  }
  if (!files.length) return
  const results = await importAndReport(files)
  // One book opened with TReader: go straight to it.
  const opened = results.filter((r) => r.status !== 'unsupported' && r.status !== 'failed')
  if (files.length === 1 && opened.length === 1 && 'book' in opened[0]) {
    nav.reset()
    nav.go({ name: 'reader', bookId: opened[0].book.id })
  }
}

export async function initIncoming() {
  if (!isNative) return
  const drain = async () => {
    const { items } = await incoming.takePending()
    if (items.length) await handleIncoming(items)
  }
  await incoming.addListener('incoming', () => void drain())
  await drain()
}
