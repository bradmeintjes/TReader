// The launch screen is native Android, so check its resources match the mockup:
// the ship icon on Forest green, a darker green in dark mode, "TReader" below.
import { describe, expect, it } from 'vitest'

const RES = '../../android/app/src/main/res/'
const xml = import.meta.glob<string>('../../android/app/src/main/res/values*/*.xml', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const drawables = Object.keys(import.meta.glob('../../android/app/src/main/res/drawable*/*'))
const read = (f: string) => xml[RES + f] ?? ''
const exists = (f: string) => drawables.includes(RES + f)
const color = (xml: string, name: string) => new RegExp(`<color name="${name}">([^<]+)<`).exec(xml)?.[1]

describe('splash screen', () => {
  const styles = read('values/styles.xml')
  const launch = /<style name="AppTheme.NoActionBarLaunch"[\s\S]*?<\/style>/.exec(styles)?.[0] ?? ''

  it('shows the app icon on Forest green, and a dark green in dark mode', () => {
    expect(launch).toContain('@color/splash_background')
    expect(launch).toContain('@drawable/ic_launcher_foreground')
    expect(color(read('values/splash.xml'), 'splash_background')).toBe('#1D4A38')
    expect(color(read('values-night/splash.xml'), 'splash_background')).toBe('#0D1512')
    expect(color(read('values/ic_launcher_background.xml'), 'ic_launcher_background')).toBe('#1D4A38')
  })

  it('has the TReader wordmark in both modes and hands over to the app theme', () => {
    expect(launch).toContain('@drawable/splash_brand')
    expect(exists('drawable-xxxhdpi/splash_brand.png')).toBe(true)
    expect(exists('drawable-night-xxxhdpi/splash_brand.png')).toBe(true)
    expect(launch).toContain('<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>')
  })

  it('no longer uses the old placeholder splash image', () => {
    expect(exists('drawable/ic_launcher_foreground.xml')).toBe(true)
    expect(styles).not.toContain('@drawable/splash<')
    expect(exists('drawable/splash.png')).toBe(false)
  })
})
