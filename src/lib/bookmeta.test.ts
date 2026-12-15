import { describe, expect, it } from 'vitest'
import { plainText, seriesFrom, seriesFromOpf } from './bookmeta'

describe('plainText', () => {
  it('keeps the words and paragraphs of an HTML summary', () => {
    expect(plainText('<p>It is a <i>truth</i> universally acknowledged.</p><p>Second   para.</p>')).toBe(
      'It is a truth universally acknowledged.\n\nSecond para.',
    )
  })
  it('handles escaped HTML and entities', () => {
    expect(plainText('&lt;p&gt;Pride &amp;amp; Prejudice&lt;/p&gt;')).toBe('Pride & Prejudice')
  })
  it('drops scripts and never returns markup', () => {
    expect(plainText('<p>Hi<script>alert(1)</script><img src=x onerror=alert(1)></p>')).toBe('Hi')
  })
  it('passes plain text through and treats missing as empty', () => {
    expect(plainText('A quiet  story.\nLine two.')).toBe('A quiet story.\n\nLine two.')
    expect(plainText(undefined)).toBe('')
    expect(plainText('   ')).toBe('')
  })
})

describe('series metadata', () => {
  const opf = (meta: string) =>
    `<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">${meta}</metadata></package>`

  it('reads an EPUB 3 series with its number', () => {
    expect(
      seriesFromOpf(
        opf(
          '<meta property="belongs-to-collection" id="c">Discworld</meta><meta refines="#c" property="collection-type">series</meta><meta refines="#c" property="group-position">4</meta>',
        ),
      ),
    ).toEqual({ name: 'Discworld', index: 4 })
  })
  it('skips collections that are not series, and reads Calibre series', () => {
    expect(
      seriesFromOpf(
        opf('<meta property="belongs-to-collection" id="c">Classics</meta><meta refines="#c" property="collection-type">set</meta>'),
      ),
    ).toBeUndefined()
    expect(seriesFromOpf(opf('<meta name="calibre:series" content="Dune"/><meta name="calibre:series_index" content="2.0"/>'))).toEqual({
      name: 'Dune',
      index: 2,
    })
  })
  it('takes foliate metadata when it has a name', () => {
    expect(seriesFrom([{ name: 'Earthsea', position: '3' }])).toEqual({ name: 'Earthsea', index: 3 })
    expect(seriesFrom({ name: undefined })).toBeUndefined()
    expect(seriesFrom(null)).toBeUndefined()
  })
})
