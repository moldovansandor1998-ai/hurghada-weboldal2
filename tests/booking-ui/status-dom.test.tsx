// Mounted React checks use jsdom; JSDOM_MODULE optionally overrides its module path.
import { createRequire } from 'node:module'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import BookingPage from '../../src/pages/BookingPage'
import BookingStatusPage from '../../src/pages/BookingStatusPage'
const require=createRequire(import.meta.url)
const jsdomPath=process.env.JSDOM_MODULE || 'jsdom'
describe('mounted status page with mock API',()=>{
 afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks()})
 it('never confirms failed or pending payments; uses the server reschedule flag', async()=>{
  const {JSDOM}=require(jsdomPath)
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/foglalas/allapot?payment=success'})
  for(const key of ['window','document','navigator','sessionStorage','HTMLElement']) vi.stubGlobal(key,dom.window[key])
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  sessionStorage.setItem('hurghada-pending-card-booking-v1',JSON.stringify({idempotencyKey:'qa',statusToken:'a'.repeat(64),fingerprint:'qa'}))
  let status={bookingId:'qa',programId:'p',bookingStatus:'pending_payment',paymentStatus:'pending',totalCents:4000,currency:'EUR',canReschedule:false,canStartNewBooking:false,checkoutUrl:'https://whop.com/checkout/qa'}
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>new Response(JSON.stringify(url.includes('catalog')?{programs:[{id:'p',operatingWeekdays:[1,3,5],departureTimes:['08:00']}]}:status),{status:200})))
  const intervalSpy=vi.spyOn(dom.window,'setInterval')
  const clearIntervalSpy=vi.spyOn(dom.window,'clearInterval')
  Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})
  const root=createRoot(document.getElementById('root')!)
  const tick=()=>new Promise(resolve=>setTimeout(resolve,30))
  await act(async()=>{root.render(<MemoryRouter><BookingStatusPage /></MemoryRouter>)})
  await act(tick)
  expect(document.querySelector('h1')?.textContent).toBe('Foglalás és fizetés állapota')
  expect(document.body.textContent).toContain('Fizetésre vár')
  const refresh=async()=>{await act(async()=>{Array.from(document.querySelectorAll('button')).find(b=>b.textContent?.includes('Állapot frissítése'))!.click();await tick()})}
  status={...status,paymentStatus:'failed'};await refresh()
  expect(document.querySelector('h1')?.textContent).toBe('Foglalás és fizetés állapota')
  expect(document.body.textContent).not.toContain('Újabb foglalás indítása')
  expect(document.querySelector('a[href="https://whop.com/checkout/qa"]')?.textContent).toContain('Fizetés folytatása')
  expect(sessionStorage.getItem('hurghada-pending-card-booking-v1')).not.toBeNull()
  const intervalId=intervalSpy.mock.results[0].value
  expect(clearIntervalSpy).not.toHaveBeenCalledWith(intervalId)
  const beforePoll=vi.mocked(fetch).mock.calls.length
  await act(async()=>{intervalSpy.mock.calls[0][0]();await tick()})
  expect(vi.mocked(fetch).mock.calls.length).toBe(beforePoll+1)
  status={...status,bookingStatus:'confirmed',paymentStatus:'paid'};await refresh()
  expect(document.body.textContent).not.toContain('Újabb foglalás indítása')
  expect(document.querySelector('h1')?.textContent).toBe('A foglalásod visszaigazoltuk')
  expect(document.body.textContent).toContain('legalább 24 órával az érintett program indulása előtt írj WhatsAppon')
  expect(document.querySelector('h2')).toBeNull()
  status={...status,canReschedule:true};await refresh();await act(tick)
  expect(document.querySelector('h2')?.textContent).toContain('Időpont módosítása')
  status={...status,canStartNewBooking:true};await refresh()
  const newBooking=Array.from(document.querySelectorAll('a')).find(a=>a.textContent?.includes('Újabb foglalás indítása'))
  expect(newBooking).toBeDefined()
  await act(async()=>newBooking!.click())
  expect(sessionStorage.getItem('hurghada-pending-card-booking-v1')).toBeNull()
  await act(async()=>root.unmount());dom.window.close()
 })
 it('locks duplicate checkout synchronously and retains uncertain payment recovery',async()=>{
  const {JSDOM}=require(jsdomPath)
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/foglalas/qa'})
  for(const key of ['window','document','navigator','sessionStorage','HTMLElement']) vi.stubGlobal(key,dom.window[key])
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  const program={id:'qa',slug:'qa',name:'QA program',currency:'EUR',adultPriceCents:4000,childPriceCents:null,infantPriceCents:null,operatingWeekdays:[0,1,2,3,4,5,6],departureTimes:['08:00'],termsVersion:'v1',cancellationTerms:'No refunds; reschedule at least 24 hours before.'}
  let checkouts=0
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
   if(url.includes('catalog')) return new Response(JSON.stringify({enabled:true,programs:[program]}))
   if(url.includes('quote')) return new Response(JSON.stringify({currency:'EUR',totalCents:4000}))
   if(url.includes('checkout')) {checkouts++;await new Promise(r=>setTimeout(r,30));return new Response(JSON.stringify({error:'QA uncertain payment',code:'UNKNOWN'}),{status:503})}
   throw new Error('Unexpected API request')
  }))
  const root=createRoot(document.getElementById('root')!)
  const tick=(ms=30)=>new Promise(resolve=>setTimeout(resolve,ms))
  await act(async()=>root.render(<MemoryRouter initialEntries={['/foglalas/qa']}><Routes><Route path="/foglalas/:programId" element={<BookingPage />} /></Routes></MemoryRouter>))
  await act(async()=>{(document.querySelector('[data-day] button:not([disabled])') as HTMLButtonElement).click()})
  await act(async()=>{const field=document.querySelector('input[autocomplete="organization"]') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!.call(field,'Makadi Palace');
    const propsKey = Object.keys(field).find(key => key.startsWith('__reactProps$'))!
    // React was loaded before this test created jsdom; call this rendered
    // field's input handler explicitly rather than rely on its legacy polyfill.
    const props=(field as unknown as Record<string,{onChange:(event:{target:HTMLInputElement})=>void}>)[propsKey];
    props.onChange({target:field});
  })
  await act(async()=>{await tick(260)})
  await act(async()=>{(document.querySelector('input[type=checkbox][required]') as HTMLInputElement).click()})
  await act(async()=>{
   const form=document.querySelector('form')!
   form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))
   form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}))
   await tick(70)
  })
  expect(checkouts).toBe(1)
  expect(document.querySelector('[role=alert]')?.textContent).toContain('QA uncertain payment')
  expect(JSON.parse(sessionStorage.getItem('hurghada-pending-card-booking-v1')!).statusToken).toHaveLength(64)
  expect(document.body.textContent).toContain('Fizetés állapotának megnyitása')
  expect(document.querySelector('input[value="cash"], option[value="cash"]')).toBeNull()
  await act(async()=>root.unmount());dom.window.close()
 })

 it('opens the mobile add-program picker immediately and updates the basket',async()=>{
  const {JSDOM}=require(jsdomPath)
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/foglalas/quad-safari'})
  for(const key of ['window','document','navigator','sessionStorage','HTMLElement']) vi.stubGlobal(key,dom.window[key])
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  const base={currency:'EUR',childPriceCents:null,infantPriceCents:null,operatingWeekdays:[0,1,2,3,4,5,6],departureTimes:['08:00'],termsVersion:'v1',cancellationTerms:'Test terms'}
  const programs=[{...base,id:'one',slug:'quad-safari',name:'Quad Safari',adultPriceCents:2500},{...base,id:'two',slug:'orange-bay',name:'Orange Bay',adultPriceCents:4000}]
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({enabled:true,programs}))))
  const root=createRoot(document.getElementById('root')!)
  await act(async()=>root.render(<MemoryRouter initialEntries={['/foglalas/quad-safari']}><Routes><Route path="/foglalas/:programId" element={<BookingPage />} /></Routes></MemoryRouter>))
  const mobileBar=document.querySelector('form > .fixed')!
  expect(mobileBar.querySelector('a')?.getAttribute('href')).toBe('#booking-summary')
  await act(async()=>mobileBar.querySelector('button')!.click())
  expect(document.querySelector('input[aria-label="Program keresése"]')).not.toBeNull()
  expect(document.querySelector('aside')?.textContent).toContain('kiválasztásra váró')
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-program-card="orange-bay"]')!.click())
  const main = '#booking-trips'
  const extra = '[data-booking-selection="orange-bay"]'
  const day = (section:string) => document.querySelector<HTMLButtonElement>(section+' [data-day] button:not([disabled])')!
  const forDate = (section:string, key:string) => document.querySelector<HTMLButtonElement>(section+' [data-day="'+key+'"] button')!
  const firstDay=day(main)
  const firstKey=firstDay.closest('[data-day]')!.getAttribute('data-day')!
  await act(async()=>firstDay.click())
  expect(forDate(extra,firstKey).disabled).toBe(true)
  const secondDay=day(extra)
  const secondKey=secondDay.closest('[data-day]')!.getAttribute('data-day')!
  expect(secondKey).not.toBe(firstKey)
  await act(async()=>secondDay.click())
  expect(forDate(main,secondKey).disabled).toBe(true)
  expect(forDate(main,firstKey).disabled).toBe(false)
  expect(forDate(extra,secondKey).disabled).toBe(false)
  await act(async()=>Array.from(document.querySelectorAll<HTMLButtonElement>(extra+' button')).find(b=>b.textContent==='Program eltávolítása')!.click())
  expect(forDate(main,secondKey).disabled).toBe(false)
  // Adding the program again must not preserve a stale blocked date.
  await act(async()=>mobileBar.querySelector('button')!.click())
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-program-card="orange-bay"]')!.click())
  expect(forDate(extra,firstKey).disabled).toBe(true)
  expect(forDate(extra,secondKey).disabled).toBe(false)
  expect(document.querySelector('aside ul')?.textContent).toContain('Orange Bay')
  expect(document.querySelector('aside')?.textContent).not.toContain('kiválasztásra váró')
  expect(mobileBar.textContent).toContain('65')
  expect(document.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true)
  await act(async()=>root.unmount());dom.window.close()
 })

 it.each(['accept','decline'] as const)('shows Super Safari only after three valid paid excursions and can %s',async(mode)=>{
  const {JSDOM}=require(jsdomPath)
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/foglalas/first'})
  for(const key of ['window','document','navigator','sessionStorage','HTMLElement']) vi.stubGlobal(key,dom.window[key])
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
  const scrolled=vi.fn()
  dom.window.HTMLElement.prototype.scrollIntoView=scrolled
  const base={currency:'EUR',childPriceCents:1000,infantPriceCents:0,operatingWeekdays:[0,1,2,3,4,5,6],departureTimes:['08:00'],termsVersion:'v1',cancellationTerms:'Test terms'}
  const programs=['first','second','third','super-safari'].map(slug=>({...base,id:slug,slug,name:slug==='super-safari'?'Super Safari':slug,adultPriceCents:slug==='super-safari'?3000:4000}))
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({enabled:true,programs}))))
  const root=createRoot(document.getElementById('root')!)
  const click=async(b:HTMLButtonElement)=>{expect(b).not.toBeNull();await act(async()=>b.click())}
  const offer=()=>document.querySelector('[data-testid="free-safari-offer"]')
  const selectDay=async(section:string)=>click(document.querySelector<HTMLButtonElement>(section+' [data-day] button:not([disabled])')!)
  const add=async(slug:string)=>{
    await click(document.querySelector<HTMLButtonElement>('form > nav button')!)
    await click(document.querySelector<HTMLButtonElement>(`[data-program-card="${slug}"]`)!)
  }
  await act(async()=>root.render(<MemoryRouter initialEntries={['/foglalas/first']}><Routes><Route path="/foglalas/:programId" element={<BookingPage />} /></Routes></MemoryRouter>))
  await selectDay('#booking-trips')
  await add('second')
  await selectDay('[data-booking-selection="second"]')
  await add('third')
  expect(offer()).toBeNull()
  await selectDay('[data-booking-selection="third"]')
  expect(offer()?.querySelector('h2')?.textContent).toBe('INGYEN SUPER SAFARI')
  expect(offer()?.textContent).toContain('1 főnek')
  const option=Array.from(offer()?.querySelectorAll('button')??[]).find(b=>b.textContent===(mode==='accept'?'Dátumot választok':'Nem szeretném'))
  await click(option!)
  expect(offer()).toBeNull()
  const row='[data-booking-selection="super-safari"]'
  if(mode==='accept'){
    expect(document.querySelectorAll(row)).toHaveLength(1)
    expect(scrolled).toHaveBeenCalled()
    expect(document.querySelector(`${row} [data-day] button[aria-pressed="true"]`)).toBeNull()
    expect(document.querySelector<HTMLSelectElement>(`${row} select[required]`)?.value).toBe('')
    expect(document.querySelector('aside ul')?.textContent).toContain('Super Safari')
    await selectDay(row)
    expect(document.querySelector<HTMLSelectElement>(`${row} select[required]`)?.value).toBe('08:00')
    expect(document.querySelectorAll(row)).toHaveLength(1)
    expect(document.querySelector('aside')?.textContent).toContain('Programok a kedvezménnyel')
  }else{
    expect(document.querySelector(row)).toBeNull()
    expect(document.querySelector('aside ul')?.textContent).not.toContain('Super Safari')
    expect(document.querySelector('aside')?.textContent).not.toContain('Programok a kedvezménnyel')
    const restore=Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Mégis megnézem az ajándék Super Safarit')
    await click(restore!)
    expect(offer()).not.toBeNull()
  }
  await act(async()=>root.unmount());dom.window.close()
 })

})
