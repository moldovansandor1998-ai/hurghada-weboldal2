// Local-only mocked browser QA. Run with PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/booking-ui/browser.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless:true,args:['--no-sandbox'] })
const base = process.env.BOOKING_TEST_URL || 'http://127.0.0.1:3000'
const out = process.env.BOOKING_SCREENSHOTS || '/tmp/hurghada-ui-screenshots'
await fs.mkdir(out,{recursive:true})
const program = {id:'test-program',slug:'orange-bay',name:'Test excursion',currency:'EUR',adultPriceCents:4000,childPriceCents:2000,infantPriceCents:0,operatingWeekdays:[1,3,5],departureTimes:['08:00','10:00'],termsVersion:'test-v1',cancellationTerms:'No refund after cancellation. Change date at least 24 hours before departure.'}
const pending={idempotencyKey:'qa-key',statusToken:'a'.repeat(64),fingerprint:'qa'}
let status={bookingId:'qa-booking',programId:program.id,bookingStatus:'pending_payment',paymentStatus:'pending',totalCents:4000,currency:'EUR',canReschedule:false,canStartNewBooking:false,checkoutUrl:'https://whop.com/checkout/qa'}
let quotes=[],checkouts=[],reschedules=[]
const context=await browser.newContext({viewport:{width:1440,height:1000}})
await context.addInitScript(()=>localStorage.setItem('hurghada-language','en'))
await context.route('**/*',async route=>{
 const url=new URL(route.request().url())
 if(url.origin!==base) return route.abort() // Never contact Supabase, real checkout, analytics, or other services.
 if(url.pathname==='/api/booking') {
  const action=url.searchParams.get('action'); const body=route.request().postDataJSON()
  let result
  if(action==='catalog') result={enabled:true,programs:[program]}
  if(action==='quote'){quotes.push(body);result={currency:'EUR',totalCents:body.adults*4000+body.children*2000+(body.transferZone==='makadi'?1000:0),lineItems:[{label:'Test quote',amountCents:body.adults*4000+body.children*2000+(body.transferZone==='makadi'?1000:0)}]}}
  if(action==='checkout'){checkouts.push(body);await new Promise(r=>setTimeout(r,200));return route.fulfill({status:503,json:{error:'Mock uncertain checkout: check status'}})}
  if(action==='status'){assert.equal(route.request().headers().authorization,`Bearer ${pending.statusToken}`);result=status}
  if(action==='reschedule'){reschedules.push(body);result={ok:true}}
  return route.fulfill({json:result??{error:'Unexpected mocked action'}})
 }
 return route.continue()
})
const page=await context.newPage()
try {
 await page.goto(`${base}/foglalas/orange-bay`)
 await page.getByRole('heading',{name:'Test excursion'}).waitFor()
 const days=page.locator('[data-day] button')
 await days.first().waitFor()
 const dayData=await days.evaluateAll(buttons=>buttons.map(b=>({disabled:b.disabled,date:b.closest('[data-day]')?.getAttribute('data-day')})))
 assert(dayData.length>20)
 for(const day of dayData.filter(d=>d.date)) { const date=new Date(`${day.date}T12:00:00`);if(!program.operatingWeekdays.includes(date.getDay()))assert(day.disabled,`Forbidden weekday enabled: ${day.date}`) }
 const dateButton=page.locator('[data-day] button:not([disabled])').first()
 const chosenDate=await dateButton.evaluate(b=>b.closest('[data-day]').getAttribute('data-day'))
 await dateButton.click()
 await page.getByLabel('Departure (Egypt local time)').selectOption('10:00')
 await page.getByLabel('Adults').fill('2')
 await page.getByLabel('Children').fill('1')
 await page.getByLabel('Hotel area').selectOption('makadi')
 await page.waitForFunction(()=>document.querySelector('aside')?.textContent?.includes('€110.00'))
 assert.deepEqual(quotes.at(-1),{programId:program.id,excursionDate:chosenDate,departureTime:'10:00',adults:2,children:1,infants:0,transferZone:'makadi'})
 await page.getByLabel('Hotel name').fill('QA Hotel')
 await page.getByLabel('Lead guest name').fill('QA Guest')
 await page.getByLabel('Email',{exact:true}).fill('qa@example.test')
 await page.getByLabel('Phone / WhatsApp, with country code').fill('+36123456789')
 await page.getByRole('checkbox').check()
 assert.equal(await page.locator('form input[value="cash"], form option[value="cash"]').count(),0)
 assert(!/slots left|sold out|manual approval/i.test(await page.locator('main').innerText()))
 await page.screenshot({path:`${out}/desktop-booking.png`,fullPage:true})
 await page.setViewportSize({width:390,height:844})
 await page.screenshot({path:`${out}/mobile-booking.png`,fullPage:true})
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Mobile horizontal overflow')
 const pay=page.getByRole('button',{name:'Pay and book'})
 await pay.evaluate(b=>{b.click();b.click()})
 await page.getByRole('alert').filter({hasText:'Mock uncertain'}).waitFor()
 assert.equal(checkouts.length,1,'Duplicate submit must invoke checkout once')
 assert(!await page.getByRole('heading',{name:'Your booking is confirmed'}).count())
 const saved=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('hurghada-pending-card-booking-v1')))
 assert.equal(saved.idempotencyKey,checkouts[0].idempotencyKey)
 // Use known status credentials for independent return/back/reload status cases.
 await page.evaluate(p=>sessionStorage.setItem('hurghada-pending-card-booking-v1',JSON.stringify(p)),pending)
 await page.goto(`${base}/foglalas/allapot?payment=success`)
 await page.getByText('Awaiting payment',{exact:true}).waitFor()
 assert.equal(await page.getByRole('heading',{name:'Your booking is confirmed'}).count(),0)
 await page.reload(); await page.getByText('Awaiting payment',{exact:true}).waitFor()
 status={...status,paymentStatus:'failed'}
 await page.getByRole('button',{name:'Refresh status'}).click()
 await page.getByText('Payment failed',{exact:true}).waitFor()
 assert.equal(await page.getByRole('heading',{name:'Your booking is confirmed'}).count(),0)
 assert.equal(await page.getByRole('link',{name:'Start another booking'}).count(),0)
 await page.getByRole('link',{name:'Continue payment'}).waitFor()
 status={...status,bookingStatus:'confirmed',paymentStatus:'paid',canReschedule:false}
 await page.getByRole('button',{name:'Refresh status'}).click()
 await page.getByRole('heading',{name:'Your booking is confirmed'}).waitFor()
 await page.getByText('The 24-hour date-change deadline has passed.').waitFor()
 assert.equal(await page.getByRole('heading',{name:'Change the date'}).count(),0)
 status={...status,canReschedule:true}
 await page.getByRole('button',{name:'Refresh status'}).click()
 await page.getByRole('heading',{name:'Change the date'}).waitFor()
 await page.locator('[data-day] button:not([disabled])').first().click()
 await page.getByLabel('Departure, Egypt local time').selectOption('08:00')
 await page.getByRole('button',{name:'Confirm new date'}).click()
 await page.getByText('Your excursion date has been changed.').waitFor()
 assert.equal(reschedules.length,1)
 await page.screenshot({path:`${out}/mobile-confirmation.png`,fullPage:true})
 await page.goto(`${base}/foglalas/orange-bay`);await page.goBack()
 await page.getByRole('heading',{name:'Your booking is confirmed'}).waitFor()
 console.log(JSON.stringify({passed:true,quoteRequests:quotes.length,checkoutRequests:checkouts.length,rescheduleRequests:reschedules.length,screenshots:out,scope:'Mocked local UI only; no live payment or backend verification'}))
} finally {await browser.close()}
