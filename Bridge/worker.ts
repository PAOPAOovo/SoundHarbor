import {neteaseProvider} from 'catalog/netease/provider'
import {neteaseRequest} from 'catalog/netease/client'
import {qqProvider} from 'catalog/qq/provider'
import {kugouProvider} from 'catalog/kugou/provider'
import {validId} from 'catalog/ids'
import {createInterface} from 'node:readline'
import {session,restore,snapshot} from './memory'
import {bilibiliProvider} from './bilibili'
import {kuwoProvider} from './kuwo'
const providers:Record<string,any>={netease:neteaseProvider,qq:qqProvider,kugou:kugouProvider,kuwo:kuwoProvider,bilibili:bilibiliProvider}
const tickets=new Map()
const resultTracks=(tracks:any[])=>({tracks:tracks.filter(t=>t&&t.id&&t.title&&t.artist!=null)})
const resultPlaylists=(playlists:any[])=>playlists.filter(pl=>pl&&pl.id&&pl.name)
function parseSimpleLrcMap(raw:string):Map<number,string>{
 const map=new Map<number,string>()
 for(const row of raw.split(/\r?\n/)){
   const m=/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(row.trim())
   if(!m)continue
   const sec=Number(m[1])*60+Number(m[2])
   const txt=m[3].trim()
   if(txt) map.set(Math.round(sec*2),txt)
 }
 return map
}
function parseNeteaseYrc(raw:string, tlyric?:string){
 const transMap=tlyric?parseSimpleLrcMap(tlyric):new Map<number,string>()
 const out:any[]=[]
 for(const row of raw.split(/\r?\n/)){
   const line=row.trim()
   if(!line.startsWith('[')) continue
   const head=/^\[(\d+),(\d+)\](.*)$/.exec(line)
   if(!head) continue
   const lineStart=Number(head[1])/1000
   const body=head[3]
   const words:any[]=[]
   const re=/\((\d+),(\d+),\d+\)([^(]*)/g
   let m:RegExpExecArray|null
   let full=''
   while((m=re.exec(body))!==null){
     const wText=m[3]
     if(!wText) continue
     words.push({start:Number(m[1])/1000,duration:Math.max(0.04,Number(m[2])/1000),text:wText})
     full+=wText
   }
   const clean=full.trim()
   if(!clean) continue
   const k=Math.round(lineStart*2)
   const translation=transMap.get(k)||transMap.get(k-1)||transMap.get(k+1)
   out.push({time:lineStart,text:clean,translation,words:words.length?words:undefined})
 }
 return out
}
async function fetchNeteaseYrc(id:string){
 try{
   const body=`id=${encodeURIComponent(id)}&cp=false&tv=0&lv=0&rv=0&kv=0&yv=0&ytv=0&yrv=0`
   const res=await fetch('https://interface.music.163.com/api/song/lyric/v1',{
     method:'POST',
     headers:{'Content-Type':'application/x-www-form-urlencoded','Cookie':'os=pc; appver=3.0.18','User-Agent':'Mozilla/5.0'},
     body,
   })
   const data:any=await res.json()
   const yrcRaw=data?.yrc?.lyric
   if(typeof yrcRaw==='string' && yrcRaw.includes('(')){
     const parsed=parseNeteaseYrc(yrcRaw, data?.tlyric?.lyric)
     if(parsed.length>=3) return parsed
   }
 }catch{}
 return null
}
async function withoutSession<T>(source:string,fn:()=>Promise<T>):Promise<T>{
 const cur=session.get(source)
 if(!cur)return fn()
 const store=snapshot()
 delete store.sessions[source]
 try{return await fn()}
 finally{if(!store.sessions[source])store.sessions[source]=cur}
}
async function loadPublicHome(p:any){
 const [rel,pls,chs]=await Promise.allSettled([
   p.newReleases?.(),
   p.playlists?.({category:'',order:'hot',limit:12}),
   p.charts?.(2),
 ])
 const relTracks=rel.status==='fulfilled'?(rel.value?.tracks||[]):[]
 const chartTracks=chs.status==='fulfilled'?(chs.value?.[0]?.entries?.map((e:any)=>e.track)||[]):[]
 const playlists=pls.status==='fulfilled'?(pls.value?.items||[]):[]
 const tracks=relTracks.length?relTracks:chartTracks
 return {tracks,playlists}
}
async function loadHome(s:string,p:any){
 let tracks:any[]=[], playlists:any[]=[]
 try{
   const data=await p.featured()
   const cardPlaylists=(data.recommendationCards||[])
     .filter((c:any)=>c.kind==='playlist'&&c.id&&c.title)
     .map((c:any)=>({id:String(c.id),source:s,name:c.title,cover:c.cover}))
   playlists=[...cardPlaylists,...(data.playlists||[])]
   if(data.tracks?.length) tracks=data.tracks
   else if(data.recommendationCards?.length){
     const radio=data.recommendationCards.find((c:any)=>c.kind==='radio'&&c.tracks?.length)
     if(radio) tracks=radio.tracks
   }
   if(!tracks.length&&data.charts?.[0]?.entries?.length){
     tracks=data.charts[0].entries.map((e:any)=>e.track)
   }
 }catch{}
 if(!tracks.length||!playlists.length){
   const pub=await loadPublicHome(p).catch(()=>({tracks:[],playlists:[]}))
   if(!tracks.length) tracks=pub.tracks
   if(!playlists.length) playlists=pub.playlists
 }
 if(!tracks.length&&!playlists.length&&session.get(s)){
   const guest=await withoutSession(s,()=>p.featured().catch(()=>loadPublicHome(p))).catch(()=>({tracks:[],playlists:[]}))
   tracks=guest.tracks?.length?guest.tracks:(guest.charts?.[0]?.entries?.map((e:any)=>e.track)||[])
   playlists=guest.playlists||[]
 }
 const seenPl=new Set<string>()
 const dedupPl=resultPlaylists(playlists).filter((pl:any)=>{
   const k=String(pl.id)
   if(seenPl.has(k))return false
   seenPl.add(k);return true
 })
 for(let i=dedupPl.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1))
   ;[dedupPl[i],dedupPl[j]]=[dedupPl[j],dedupPl[i]]
 }
 const cleanTracks=resultTracks(tracks.slice(0,24)).tracks
 const cleanPlaylists=dedupPl.slice(0,15)
 if(!cleanTracks.length&&!cleanPlaylists.length) fail('暂时无法获取推荐内容，请稍后重试')
 return {tracks:cleanTracks,playlists:cleanPlaylists}
}
async function loadDaily(s:string,p:any){
 try{
   const daily=await p.dailySongs()
   const clean=resultTracks(daily?.tracks||[])
   if(clean.tracks.length) return clean
 }catch{}
 try{
   if(p.personalFm){
     const fm=await p.personalFm()
     const clean=resultTracks(Array.isArray(fm)?fm:[])
     if(clean.tracks.length) return clean
   }
 }catch{}
 const home=await loadHome(s,p)
 if(home.tracks.length) return {tracks:home.tracks}
 return fail('暂时无法获取每日推荐，请稍后重试')
}
let previous=''
function saveIfChanged(){
 const value=JSON.stringify(snapshot())
 if(value!==previous){
   previous=value
   process.stdout.write(JSON.stringify({vault:Buffer.from(value).toString('base64')})+'\n')
 }
}
const fail=(msg:string)=>{throw Error(msg)}
async function route({source:s,op,arg='',offset=0,quality}:any){
 if(op==='initialize'){
   if(arg)restore(JSON.parse(Buffer.from(arg,'base64').toString()))
   previous=JSON.stringify(snapshot())
   return {}
 }
 if(!providers[s])return fail('平台尚未接入')
 const p=providers[s], a=p.account
 const checkId=(kind:'song'|'playlist'|'artist',val:string)=>{
   if(s==='bilibili')return /^[A-Za-z0-9_:-]{2,64}$/.test(val)
   if(s==='kuwo')return /^\d{1,20}$/.test(val)
   return validId(s as any,kind,val)
 }
 switch(op){
 case 'profile': return {profile:a ? await a.profile() : null, expired:session.takeExpired(s)}
 case 'logout': tickets.delete(s);session.clear(s);return {}
 case 'qr':{
   if(!a?.qrCreate)return fail('该平台不支持扫码登录')
   const qr=await a.qrCreate()
   tickets.set(s,qr.key)
   return {qrText:qr.url,image:qr.image?.split(',')[1]}
 }
 case 'poll':{
   if(!a?.qrCheck)return {status:'expired'}
   const key=tickets.get(s)
   if(!key)return {status:'expired'}
   const response=await a.qrCheck(key)
   if(tickets.get(s)!==key){if(response.status==='success')session.clear(s);return {status:'expired'}}
   if(response.status==='expired'||response.status==='success')tickets.delete(s)
   return response
 }
 case 'search':{
   if(!arg.trim()||arg.length>180)return fail('请输入较短的歌名或歌手名')
   if(offset===0){
     const [data,pl,ar]=await Promise.all([
       p.search(arg,'song',0,30),
       p.search(arg,'playlist',0,10).catch(()=>({items:[]})),
       p.search(arg,'artist',0,4).catch(()=>({items:[]}))
     ])
     const artists=(ar.items||[]).filter((a:any)=>a&&a.id&&a.name).slice(0,4)
     return {...resultTracks(data.items),playlists:resultPlaylists(pl.items||[]).slice(0,10),artists,more:data.hasMore}
   }
   const data=await p.search(arg,'song',offset,30)
   return {...resultTracks(data.items),more:data.hasMore}
 }
 case 'artist':{
   if(!p.artistSongs||!checkId('artist',arg)) return fail('艺人标识无效')
   const data=await p.artistSongs(arg,offset,50)
   return {...resultTracks(data.items||[]),more:data.hasMore}
 }
 case 'home': return await loadHome(s,p)
 case 'daily': return p.dailySongs ? await loadDaily(s,p) : {tracks:(await loadHome(s,p)).tracks}
 case 'mine': return {playlists:a?.userPlaylists ? await a.userPlaylists() : []}
 case 'playlist':{
   if(!checkId('playlist',arg)) return fail('歌单标识无效')
   const data=await p.playlistDetail(arg,offset,50)
   return {...resultTracks(data.tracks),more:data.hasMore}
 }
 case 'play':{
   if(!checkId('song',arg))return fail('曲目标识无效')
   if(s!=='kuwo'&&!session.get(s))return fail('请先登录歌曲所属平台')
   const media=await p.songSource(arg,quality==='lossless'?'lossless':'exhigh')
   if(media.trial)return fail('该账号只能试听，请确认会员权益或选择其他版本')
   if(s!=='kuwo'&&!session.get(s))return fail('登录已过期，请重新登录')
   const url=new URL(media.url)
   if(url.protocol!=='https:')return fail('平台未提供安全播放地址')
   return {url:url.href,level:media.level}
 }
 case 'lyrics':{
   if(!checkId('song',arg))return fail('曲目标识无效')
   if(s==='netease'){
     const yrc=await fetchNeteaseYrc(arg)
     if(yrc&&yrc.length) return {lyrics:yrc}
   }
   const l=await p.lyrics(arg)
   return {lyrics:(l?.lines||[]).map((x:any)=>({time:Number(x.time)||0,text:String(x.text||''),translation:x.translation?String(x.translation):undefined})).filter((x:any)=>x.text.trim())}
 }
 case 'cookies': return {cookies:s==='bilibili'?(session.get('bilibili')?.cookie||{}):{}}
 case 'scrobble':{
   if(s!=='netease'||!session.get('netease')||!validId('netease','song',arg))return {}
   const secs=Math.max(15,Math.min(3600,Math.round(Number(offset)||30)))
   await neteaseRequest('/feedback/weblog',{
     logs:JSON.stringify([{action:'play',json:{download:0,end:'playend',id:Number(arg),sourceId:'',time:secs,type:'song',wifi:0}}])
   }).catch(()=>{})
   return {}
 }
 default:return fail('不支持的操作')
 }
}
const rl=createInterface({input:process.stdin})
rl.on('line',async line=>{
 let id,result
 try{const msg=JSON.parse(line);id=msg.id;result=await route(msg)}
 catch(e:any){
   const message=String(e.message||'')
   result={error:/[\u4e00-\u9fff]/.test(message)&&!/[=/]|https?:|[a-z0-9]{20}/i.test(message)?message.slice(0,90):'平台暂时没有响应，请检查网络后重试'}
 }
 saveIfChanged()
 process.stdout.write(JSON.stringify({id,...result})+'\n')
})
rl.on('close',()=>process.exit(0))
