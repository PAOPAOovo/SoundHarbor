// Each account lives in memory. Only the native host can persist a snapshot in Keychain.
import {randomBytes} from 'node:crypto'
let store:any={deviceId:randomBytes(26).toString('hex').toUpperCase(),sessions:{}}
export const restore=(s:any)=>{if(s?.sessions && s.deviceId) store=s}
export function snapshot(){ return store }
const expired=new Set()
export const session={
 deviceId:()=>store.deviceId,
 get:(source:string)=>store.sessions[source],
 set(source:string,cookie:any,profile:any){store.sessions[source]={cookie,profile,savedAt:Date.now()};expired.delete(source)},
 updateCookie(source:string,patch:any){
   const s=this.get(source)
   if(s) Object.assign(s.cookie,Object.fromEntries(Object.entries(patch).filter(([,v])=>v)))
 },
 setProfile(source:string,profile:any,expected:any){
   const s=this.get(source)
   if(!s||Object.entries(expected||{}).some(([k,v])=>s.cookie[k]!==v))return false
   s.profile=profile
   return true
 },
 clear(source:string,options:any={}){
   if(options.expired&&this.get(source))expired.add(source)
   else expired.delete(source)
   delete store.sessions[source]
 },
 takeExpired:(source:string)=>expired.delete(source)
}
