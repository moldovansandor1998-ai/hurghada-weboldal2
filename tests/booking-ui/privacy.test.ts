import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8')
const pixelScript=Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)).map(match=>match[1]).find(script=>script.includes('connect.facebook.net'))!
// Evaluate only the inline bootstrap against inert DOM stubs. Never load a resource.
function inspectPixel(url:string) {
 const parsed=new URL(url),inserted:unknown[]=[],listeners:unknown[]=[]
 const context:Record<string,unknown>={location:{pathname:parsed.pathname,hash:parsed.hash},document:{
  createElement:()=>({}),
  getElementsByTagName:()=>[{parentNode:{insertBefore:(node:unknown)=>inserted.push(node)}}],
  addEventListener:(...args:unknown[])=>listeners.push(args),
 }}
 context.window=context
 runInNewContext(pixelScript,context,{timeout:1000})
 return {context,inserted,listeners}
}
describe('booking analytics isolation',()=>{
 it.each([
  '/foglalas',
  '/foglalas/orange-bay',
  `/foglalas/allapot#booking=12345678-1234-4123-8123-123456789abc&token=${'a'.repeat(64)}`,
  '/foglalas/allapot?receipt=12345678-1234-4123-8123-123456789abc',
  '/admin',
  '/admin/bookings',
  '/#/foglalas',
  '/#/foglalas/allapot?receipt=qa',
  '/#/admin',
  '/#/admin?tab=bookings',
  '/#/foglalas?x=1',
  '/#/admin/bookings',
 ])('does not initialize, load, or track Pixel at %s',path=>{
  const {context,inserted,listeners}=inspectPixel(`https://example.test${path}`)
  expect(context.fbq).toBeUndefined()
  expect(inserted).toHaveLength(0)
  expect(listeners).toHaveLength(0)
 })
 it('preserves homepage Pixel initialization and PageView without loading external code',()=>{
  const {context,inserted,listeners}=inspectPixel('https://example.test/')
  expect(inserted).toHaveLength(1)
  expect(inserted[0]).toMatchObject({src:'https://connect.facebook.net/en_US/fbevents.js'})
  const queue=(context.fbq as unknown as {queue:ArrayLike<unknown>[]}).queue.map(args=>Array.from(args))
  expect(queue).toEqual([['init','1593801205483762'],['track','PageView']])
  expect(listeners).toHaveLength(1)
 })
 it.each(['ProgramDetails'])('%s booking links use document navigation to discard existing analytics',file=>{
  const source=readFileSync(new URL(`../../src/sections/${file}.tsx`,import.meta.url),'utf8')
  const bookingLinks=(source.match(/<Link\b[\s\S]*?>/g)??[]).filter(tag=>tag.includes('/foglalas'))
  expect(bookingLinks.length).toBeGreaterThan(0)
  expect(bookingLinks.every(tag=>/\breloadDocument\b/.test(tag))).toBe(true)
 })
})
