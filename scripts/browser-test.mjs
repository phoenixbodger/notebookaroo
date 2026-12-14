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

  // #hashtags render as clickable chips in the editor.
  await page.waitForFunction(() => document.querySelectorAll('.tiptap-editor .hashtag').length > 0, {
    timeout: 8000,
  })
  const hashtagText = await page.$eval('.tiptap-editor .hashtag', (el) => el.textContent)
  check(hashtagText?.startsWith('#'), `editor renders a #hashtag chip ("${hashtagText}")`)

  // Open the tag manager from the header and browse by tag.
  const tagsOpened = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('.header-btn')].find((b) => b.textContent?.includes('Tags'))
    if (btn) {
      btn.click()
      return true
    }
    return false
  })
  check(tagsOpened, 'clicked the Tags button in the header')
  if (tagsOpened) {
    await page.waitForFunction(() => document.querySelector('.tag-manager') !== null, { timeout: 8000 })
    const tagListed = await page.evaluate(() => document.body.innerText.includes('#ideas'))
    check(tagListed, 'tag manager lists the seeded #ideas tag')
    const tagClicked = await page.evaluate(() => {
      const row = [...document.querySelectorAll('.tag-row')].find((r) => r.textContent?.includes('#ideas'))
      if (row) {
        row.click()
        return true
      }
      return false
    })
    check(tagClicked, 'clicked the #ideas tag')
    await page.waitForFunction(() => document.querySelectorAll('.tag-page-row').length > 0, { timeout: 8000 })
    check(true, 'tag manager shows the pages using #ideas')
  }

  // Create a new page via the "+" options menu on the Welcome section row.
  const addClicked = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const sectionRow = rows.find(
      (r) => r.textContent.includes('Welcome') && !r.textContent.includes('Notebookaroo'),
    )
    const btn = sectionRow?.querySelector('.node-action[title="More options"]')
    if (btn) {
      btn.click()
      return true
    }
    return false
  })
  check(addClicked, 'clicked the options menu button (ellipsis) on the Welcome section')

  if (addClicked) {
    // The "+" button opens a menu of add options — pick "New Page".
    await page.waitForFunction(
      () => [...document.querySelectorAll('.context-menu-item')].some((b) => b.textContent?.trim() === 'New Page'),
      { timeout: 8000 },
    )
    const addMenuPicked = await page.evaluate(() => {
      const item = [...document.querySelectorAll('.context-menu-item')].find(
        (b) => b.textContent?.trim() === 'New Page',
      )
      if (item) {
        item.click()
        return true
      }
      return false
    })
    check(addMenuPicked, 'add menu offers "New Page" for a section and it was picked')

    // New pages open straight into the editor; set its title there.
    await page.waitForFunction(() => document.querySelector('.page-title-input') !== null, { timeout: 8000 })
    const untitled = await page.$eval('.page-title-input', (el) => el.value)
    check(untitled === 'Untitled page', `new page opens in the editor (title: "${untitled}")`)

    await page.click('.page-title-input')
    await page.keyboard.down('Control')
    await page.keyboard.press('A')
    await page.keyboard.up('Control')
    await page.keyboard.type('Fresh Page')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('Fresh Page'), { timeout: 15000 })
    check(true, 'new page titled "Fresh Page" persisted in the sidebar')
  }

  // Rename via the pencil icon (inline rename input).
  const renameClicked = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const row = rows.find((r) => r.textContent.includes('Fresh Page'))
    const btn = row?.querySelector('.node-action[title="More options"]')
    if (btn) {
      btn.click()
      return true
    }
    return false
  })
  check(renameClicked, 'clicked the options menu button (ellipsis) to rename')

  if (renameClicked) {
    await page.waitForFunction(
      () => [...document.querySelectorAll('.context-menu-item')].some((b) => b.textContent?.trim() === 'Rename'),
      { timeout: 8000 },
    )
    const renamePicked = await page.evaluate(() => {
      const item = [...document.querySelectorAll('.context-menu-item')].find(
        (b) => b.textContent?.trim() === 'Rename',
      )
      if (item) {
        item.click()
        return true
      }
      return false
    })
    check(renamePicked, 'options menu offers "Rename" and it was picked')
    await page.waitForFunction(() => document.querySelector('.node-input') !== null, { timeout: 8000 })
    check(true, 'inline rename input appeared after picking Rename')
    await new Promise((resolve) => setTimeout(resolve, 250)) // let the input autofocus + select
    await page.keyboard.type('Renamed Page')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.body.innerText.includes('Renamed Page'), { timeout: 15000 })
    check(true, 'rename via options menu persisted as "Renamed Page"')
  }

  // Delete via the trash icon (with a confirmation popup).
  let deleteDialogMsg = ''
  page.on('dialog', (dialog) => {
    deleteDialogMsg = dialog.message()
    dialog.accept()
  })
  const deleteClicked = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const row = rows.find((r) => r.textContent.includes('Renamed Page'))
    const btn = row?.querySelector('.node-action[title="More options"]')
    if (btn) {
      btn.click()
      return true
    }
    return false
  })
  check(deleteClicked, 'clicked the options menu button (ellipsis) to delete')

  if (deleteClicked) {
    await page.waitForFunction(
      () => [...document.querySelectorAll('.context-menu-item')].some((b) => b.textContent?.trim() === 'Delete'),
      { timeout: 8000 },
    )
    const deletePicked = await page.evaluate(() => {
      const item = [...document.querySelectorAll('.context-menu-item')].find(
        (b) => b.textContent?.trim() === 'Delete',
      )
      if (item) {
        item.click()
        return true
      }
      return false
    })
    check(deletePicked, 'options menu offers "Delete" and it was picked')
    await page.waitForFunction(() => !document.body.innerText.includes('Renamed Page'), { timeout: 15000 })
    check(deleteDialogMsg.includes('Renamed Page'), `confirmation popup asked before deleting (msg: "${deleteDialogMsg}")`)
    check(true, 'page deleted through the options menu was removed from the sidebar')
  }

  // Re-open a page so there is an editor for the autosave check below.
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.tree-node')].find((r) => r.textContent.includes('Welcome to Notebookaroo'))
    row?.click()
  })
  await page.waitForFunction(() => document.querySelector('.tiptap-editor p') !== null, { timeout: 8000 })
  check(true, 'reopened a page for the autosave check')

  // ---- Mobile responsive view (phone-sized viewport) ----
  const mobile = await browser.newPage()
  await mobile.setViewport({ width: 375, height: 667 })
  const mobileErrors = []
  mobile.on('console', (msg) => {
    if (msg.type() === 'error') mobileErrors.push(msg.text())
  })
  mobile.on('pageerror', (err) => mobileErrors.push(`pageerror: ${err.message}`))
  await mobile.goto(URL, { waitUntil: 'networkidle0', timeout: 30000 })
  await mobile.waitForFunction(() => document.body.innerText.includes('Getting Started'), { timeout: 15000 })

  const menuVisible = await mobile.$eval('.header-menu-btn', (el) => {
    const s = getComputedStyle(el)
    return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().width > 0
  })
  check(menuVisible, 'hamburger menu button is visible on a phone-sized viewport')

  const closedX = await mobile.$eval('.sidebar', (el) => el.getBoundingClientRect().left)
  check(closedX < 0, 'sidebar drawer is hidden off-canvas when closed')

  await mobile.click('.header-menu-btn')
  await new Promise((resolve) => setTimeout(resolve, 400)) // let the slide-in transition settle
  const openX = await mobile.$eval('.sidebar', (el) => el.getBoundingClientRect().left)
  check(openX >= 0, 'sidebar drawer slides in when opened')
  const backdropVisible = await mobile.$eval('.sidebar-backdrop', (el) => getComputedStyle(el).display !== 'none')
  check(backdropVisible, 'backdrop overlay is shown behind the open drawer')

  // Selecting a page should auto-close the drawer and leave the editor full-width.
  // First expand the Welcome section so its page is visible in the drawer.
  await mobile.evaluate(() => {
    const rows = [...document.querySelectorAll('.tree-node')]
    const sectionRow = rows.find((r) => r.textContent.includes('Welcome') && !r.textContent.includes('Notebookaroo'))
    const chevron = sectionRow?.querySelector('.chevron')
    chevron?.click()
  })
  await mobile.waitForFunction(
    () => [...document.querySelectorAll('.tree-node')].some((r) => r.textContent.includes('Welcome to Notebookaroo')),
    { timeout: 8000 },
  )
  await mobile.evaluate(() => {
    const row = [...document.querySelectorAll('.tree-node')].find((r) => r.textContent.includes('Welcome to Notebookaroo'))
    row?.click()
  })
  await mobile.waitForFunction(() => document.querySelector('.toolbar') !== null, { timeout: 8000 })
  await new Promise((resolve) => setTimeout(resolve, 400))
  const closedAfterNav = await mobile.$eval('.sidebar', (el) => el.getBoundingClientRect().left)
  check(closedAfterNav < 0, 'drawer auto-closes after selecting a page')
  const mainW = await mobile.$eval('.main', (el) => el.getBoundingClientRect().width)
  check(mainW > 300, `main editor takes full mobile width (${Math.round(mainW)}px)`)
  await mobile.close()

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
