import { test, expect } from '@playwright/test'

async function connect(page, axes, buttons, mapping = '') {
  await page.addInitScript(
    ({ axes, buttons, mapping }) => {
      window.device = {
        id: 'Test joystick',
        mapping,
        axes: Array(axes).fill(0),
        buttons: Array.from({ length: buttons }, () => ({ value: 0 })),
        index: 2,
        connected: true,
      }
      Object.defineProperty(navigator, 'getGamepads', { value: () => [null, null, window.device] })
    },
    { axes, buttons, mapping },
  )
  await page.goto('/')
}
test('start, hear the worklet, steer, change kit and play FX', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.keyboard.press('Space')
  await expect(page.locator('#peak')).not.toHaveText('−∞ dB')
  await expect(page.locator('#steps .past').first()).toBeVisible()
  await page.keyboard.press('KeyD')
  await expect(page.locator('#leftX')).toHaveText('A♭1')
  await page.locator('#right').click({ position: { x: 10, y: 4 } })
  await expect(page.locator('#rightX')).toHaveText('1/2')
  await page.selectOption('#kit', '2')
  await expect(page.locator('#bpm')).toHaveText('145')
  await page.keyboard.down('Digit3')
  await expect(page.locator('#state')).toHaveText('Build')
  await page.keyboard.up('Digit3')
  await expect(page.locator('#groove')).toHaveValue('1')
  await page.keyboard.down('Digit1')
  await expect(page.locator('#state')).toHaveText('Stutter')
  await page.keyboard.up('Digit1')
  await page.locator('#arm').click()
  await expect(page.locator('#state')).toHaveText('Standby')
  await expect(page.locator('#peak')).toHaveText('−∞ dB')
  await page.locator('#laser').click()
  await expect(page.locator('#peak')).not.toHaveText('−∞ dB')
  expect(errors).toEqual([])
})
test('FPV telemetry, latched switch, throttle, bind and persist', async ({ page }) => {
  await connect(page, 8, 8)
  await page.click('#connect')
  await expect(page.locator('#channels>div')).toHaveCount(16)
  await page.evaluate(() => {
    window.device.axes[2] = 0.8
    window.device.buttons[0].value = 1
  })
  await expect(page.locator('#leftY')).toHaveText('90%')
  await expect(page.locator('#arm')).toHaveAttribute('aria-pressed', 'true')
  await page.selectOption('#role', 'pitch')
  await page.click('#learn')
  await page.evaluate(() => {
    window.device.axes[6] = -0.91
  })
  await expect(page.locator('#source')).toHaveValue('a6')
  await page.evaluate(() => {
    window.device.axes[6] = 0.88
  })
  await expect(page.locator('#limits')).toContainText('0.88')
  await page.click('#range')
  await page.click('#invert')
  await page.reload()
  await page.click('#connect')
  await page.selectOption('#role', 'pitch')
  await expect(page.locator('#source')).toHaveValue('a6')
  await expect(page.locator('#invert')).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => {
    window.device.axes[6] = 0.88
  })
  await expect(page.locator('#leftX')).toHaveText('B♭0')
  await page.evaluate(() => {
    window.device.connected = false
  })
  await expect(page.locator('#channels')).toHaveCount(0)
})
test('standard controls, trigger, bumper, momentary pad and disconnection', async ({ page }) => {
  await connect(page, 4, 17, 'standard')
  await page.click('#connect')
  await expect(page.locator('#mode')).toHaveValue('pad')
  await page.evaluate(() => {
    for (const i of [0, 5, 9]) window.device.buttons[i].value = 1
    window.device.buttons[7].value = 0.94
  })
  await expect(page.locator('#state')).toHaveText('Stutter')
  await expect(page.locator('#patch')).toHaveValue('1')
  await expect(page.locator('#leftY')).toHaveText('94%')
  await page.evaluate(() => {
    window.device.connected = false
  })
  await expect(page.locator('#state')).toHaveText('Armed')
})
test('thumb-sized layouts fit and simultaneous pointers steer independently', async ({ page }) => {
  await page.goto('/')
  for (const [width, height] of [
    [1440, 900],
    [1160, 720],
    [800, 650],
    [390, 844],
    [844, 390],
    [678, 335],
    [320, 640],
    [390, 682],
    [360, 780],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.body.scrollWidth <= innerWidth &&
            document.getElementById('vox').getBoundingClientRect().bottom <= innerHeight,
        ),
      )
      .toBeTruthy()
  }
  const touch = await page.context().newCDPSession(page)
  const [a, b] = await Promise.all(['left', 'right'].map((id) => page.locator('#' + id).boundingBox()))
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: a.x + 20, y: a.y + 9, id: 1 },
      { x: b.x + b.width - 29, y: b.y + 14, id: 2 },
    ],
  })
  await expect(page.locator('#rightX')).toHaveText('1/32')
  await expect(page.locator('#leftX')).toHaveText('B♭0')
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
})
