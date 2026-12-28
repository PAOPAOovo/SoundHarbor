const {spawn}=require('node:child_process'), assert=require('node:assert/strict')
const worker=spawn(process.execPath,[process.argv[2]||'build/catalog.cjs'],{stdio:['pipe','pipe','inherit']})
let seq=0, calls=new Map()
require('node:readline').createInterface({input:worker.stdout}).on('line',line=>{
 const r=JSON.parse(line)
 if(r.vault)return
 calls.get(r.id)(r)
})
const call=(source,op,arg='')=>new Promise(resolve=>{
 const id=++seq
 calls.set(id,resolve)
 worker.stdin.write(JSON.stringify({id,source,op,arg})+'\n')
})
async function test(source){
 assert.equal((await call(source,'profile')).profile,null)
 assert.match((await call(source,'play',source==='qq'?'abcdef':'123')).error,/请先登录/)
 assert.equal((await call(source,'poll')).status,'expired')
 if(!process.env.LIVE)return
 await Promise.all(['home','search','qr'].map(async op=>{
   const r=await call(source,op,op==='search'?'陈奕迅':'')
   console.log(source,op,r.error||[r.tracks?.length,r.playlists?.length,!!(r.image||r.qrText)])
   if(r.error)process.exitCode=1
   if(op==='home'&&r.playlists?.length){
     const p=await call(source,'playlist',r.playlists[0].id)
     console.log(source,'playlist',p.error||p.tracks?.length)
   }
 }))
}
;(async()=>{
 await call('','initialize')
 assert.match((await call('huawei','qr')).error,/尚未接入/)
 await Promise.all(['qq','netease'].map(test))
 console.log('Guest and isolation tests passed')
})().finally(()=>worker.stdin.end())
