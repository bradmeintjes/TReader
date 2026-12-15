import { describe, expect, it } from 'vitest'
import { plainText } from './bookmeta'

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
