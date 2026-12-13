/* End-to-end browser smoke test using puppeteer-core + the system Chrome.
 * Run `npm run test:browser` (requires the preview server on port 5299). */
import puppeteer from 'puppeteer-core'

const CHROME =
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const URL = process.env.URL ?? 'http://localhost:5299/'

const results = []
function check(cond, msg) {
  results.push({ ok: !!cond, msg })
  console.log(`  ${cond ? '✓' : '✗'} ${msg}`)
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu'],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))

  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 30000 })

  // Wait for the seeded sidebar to render.
  await page.waitForFunction(
    () => document.body.innerText.includes('Getting Started'),
    { timeout: 15000 },
  )

  const bodyText = await page.evaluate(() => document.body.innerText)

  check(bodyText.includes('Getting Started'), 'sidebar shows the seeded notebook')
  check(bodyText.includes('Welcome'), 'sidebar shows the Welcome section')
  check(bodyText.includes('Templates'), 'sidebar shows the Templates section group')

  // Expand the Welcome section so its pages become visible.
  const expanded = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const sectionRow = rows.find((r) => r.textContent.includes('Welcome') && !r.textContent.includes('Notebookaroo'))
    const chevron = sectionRow?.querySelector('.chevron')
    if (chevron) {
      chevron.click()
      return true
    }
    return false
  })
  check(expanded, 'expanded the Welcome section')

  // Open the "Welcome to Notebookaroo" page from the sidebar.
  await page.waitForFunction(
    () => [...document.querySelectorAll('.tree-node')].some((r) => r.textContent.includes('Welcome to Notebookaroo')),
    { timeout: 8000 },
  )
  const opened = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const row = rows.find((r) => r.textContent.includes('Welcome to Notebookaroo'))
    if (row) {
      row.click()
      return true
    }
    return false
  })
  check(opened, 'clicked the Welcome to Notebookaroo page')

  await page.waitForFunction(() => document.querySelector('.toolbar') !== null, {
    timeout: 10000,
  })
  check(true, 'formatting toolbar is rendered')

  // Title input present with the page title
  const title = await page.$eval('.page-title-input', (el) => el.value)
  check(title === 'Welcome to Notebookaroo', `page title input has value "${title}"`)

  // Wait for editor content to render a heading
  const hasHeading = await page.$eval('.tiptap-editor h1', (el) => el.textContent)
  check(hasHeading.includes('Welcome to Notebookaroo'), 'editor heading rendered')

  // Create a new page via the "+" button on the Welcome section row.
  const addClicked = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const sectionRow = rows.find(
      (r) => r.textContent.includes('Welcome') && !r.textContent.includes('Notebookaroo'),
    )
    const btn = sectionRow?.querySelector('.add-btn')
    if (btn) {
      btn.click()
      return true
    }
    return false
  })
  check(addClicked, 'clicked the add button on the Welcome section')

  if (addClicked) {
    await page.waitForFunction(() => document.querySelector('.node-input') !== null, {
      timeout: 8000,
    })
    check(true, 'inline rename input appeared after creating a new page')

    // Give the input a moment to settle, then type a name and press Enter.
    await new Promise((resolve) => setTimeout(resolve, 300))
    await page.type('.node-input', 'Fresh Page')
    await new Promise((resolve) => setTimeout(resolve, 300))
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('Fresh Page'), {
      timeout: 15000,
    })
    check(true, 'new page named "Fresh Page" persisted in the sidebar')
  }

  // Verify autosave persists editor content: type into the editor and wait.
  await page.click('.tiptap-editor p')
  await page.keyboard.type(' Hello from the browser test')
  await new Promise((resolve) => setTimeout(resolve, 1200)) // debounce + write
  const savedText = await page.evaluate(async (id) => {
    const req = indexedDB.open('notebookaroo')
    return new Promise((resolve) => {
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('pages', 'readonly')
        const get = tx.objectStore('pages').get(id)
        get.onsuccess = () => resolve(get.result?.content ?? '')
      }
      req.onerror = () => resolve('')
    })
  }, await page.evaluate(() => location.hash.replace('#/p/', '')))
  check(savedText.includes('Hello from the browser test'), 'editor content autosaved to IndexedDB')

  console.log(`\nConsole errors: ${errors.length}`)
  for (const err of errors.slice(0, 5)) console.log('  -', err)
  const failed = results.filter((r) => !r.ok).length
  console.log(failed === 0 ? '\nBROWSER TEST PASSED ✓' : `\n${failed} CHECK(S) FAILED ✗`)
  process.exit(failed === 0 ? 0 : 1)
} finally {
  await browser.close()
}
