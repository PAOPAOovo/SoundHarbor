const child=require('node:child_process')
const test=`(async()=>{
for (const host of ['https://music.163.com/','https://y.qq.com/','https://rss.marketingtools.apple.com/api/v2/cn/music/most-played/25/songs.json']){
 try{const r=await fetch(host,{method:'HEAD',signal:AbortSignal.timeout(8000)});console.log(host,r.status)}
 catch(e){console.log(host,e.name,e.cause?.code)}
}
})()`
for (const env of [{LANG:'zh_CN.UTF-8',PATH:'/usr/bin:/bin'},process.env])child.spawn(process.execPath,['-e',test],{env,stdio:'inherit'})
