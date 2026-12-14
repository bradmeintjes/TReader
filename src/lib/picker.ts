// "Choose files": the system file picker, then import and a short summary.
import { library, type ImportResult } from './library.svelte'
import { toast } from './toast.svelte'

export function importSummary(results: ImportResult[]): string {
  const added = results.filter((r) => r.status === 'added' || r.status === 'restored').length
  const dupes = results.filter((r) => r.status === 'duplicate').length
  const bad = results.filter((r) => r.status === 'unsupported' || r.status === 'failed')
  const parts: string[] = []
  if (added) parts.push(added === 1 ? 'Added 1 book.' : `Added ${added} books.`)
  if (dupes) parts.push(dupes === 1 ? 'Already in your library.' : `${dupes} already in your library.`)
  if (bad.length === 1) parts.push(`Can't open ${'name' in bad[0] ? bad[0].name : 'that file'}.`)
  else if (bad.length > 1) parts.push(`Can't open ${bad.length} files.`)
  return parts.join(' ')
}

export async function importAndReport(files: File[]): Promise<ImportResult[]> {
  const results = await library.importFiles(files)
  const msg = importSummary(results)
  if (msg) toast.show(msg)
  return results
}

export function chooseFiles(): Promise<ImportResult[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.style.display = 'none'
    input.addEventListener('change', async () => {
      const files = [...(input.files ?? [])]
      input.remove()
      resolve(files.length ? await importAndReport(files) : [])
    })
    input.addEventListener('cancel', () => {
      input.remove()
      resolve([])
    })
    document.body.append(input)
    input.click()
  })
}
