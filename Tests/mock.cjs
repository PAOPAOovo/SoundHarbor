const assert=require('node:assert/strict')
const esbuild=require('../../cocomusic/node_modules/esbuild')
const path=require('node:path')
const {spawn}=require('node:child_process')
async function run(){
  await esbuild.build({
    entryPoints:['Bridge/worker.ts'],platform:'node',format:'cjs',bundle:true,outfile:'build/test-host.cjs',
    plugins:[{name:'isolation',setup(build){
      build.onResolve({filter:/^catalog\/(qq|netease|kugou)\/provider/},args=>({path:args.path,namespace:'fake'}))
      build.onResolve({filter:/^catalog\/netease\/client$/},args=>({path:args.path,namespace:'fakeclient'}))
      build.onResolve({filter:/^catalog\/ids/},()=>({path:path.resolve('../cocomusic/src/server/music/ids.ts')}))
      build.onResolve({filter:/^memory$/},()=>({path:path.resolve('Bridge/memory.ts')}))
      build.onLoad({filter:/.*/,namespace:'fakeclient'},()=>({contents:'export const neteaseRequest=async()=>({})'}))
      build.onLoad({filter:/.*/,namespace:'fake'},args=>{
        const s=args.path.split('/')[1]
        return {contents:`
          import {session} from 'memory'
          const who='${s}'
          export const ${s}Provider={
            account:{
              qrCreate:async()=>({key:'local-test',url:'none'}),
              qrCheck:async()=>{session.set(who,{}, {nickname:who});return {profile:{nickname:who},status:'success'}},
              profile:async()=>session.get(who)?.profile || null
            },
            songSource:async id=>({url:'https://'+who+'.invalid/'+id,trial:id==='123'?{start:0,end:30}:undefined})
          }
        `}
      })
    }}]
  })
  const cp=spawn(process.execPath,['build/test-host.cjs'],{stdio:['pipe','pipe','inherit']})
  const messages=require('node:readline').createInterface({input:cp.stdout})[Symbol.asyncIterator]()
  let vault='',id=0
  async function send(source,op,arg=''){
    cp.stdin.write(JSON.stringify({id:++id,source,op,arg})+'\n')
    for(;;){
      const {value}=await messages.next()
      const reply=JSON.parse(value)
      if(reply.vault){vault=reply.vault;continue}
      assert.equal(reply.id,id)
      return reply
    }
  }
  try{
    await send('','initialize')
    await send('qq','qr')
    await send('qq','poll')
    assert.match((await send('netease','play','456')).error,/登录/)
    await send('netease','qr')
    await send('netease','poll')
    assert.equal((await send('qq','profile')).profile.nickname,'qq')
    assert.equal((await send('netease','profile')).profile.nickname,'netease')
    assert.match((await send('netease','play','123')).error,/试听/)
    assert.equal((await send('netease','play','456')).url,'https://netease.invalid/456')
    assert.equal((await send('qq','play','abcdef')).url,'https://qq.invalid/abcdef')
    await send('netease','logout')
    await send('','initialize',vault)
    assert.equal((await send('netease','profile')).profile,null)
    assert.equal((await send('qq','profile')).profile.nickname,'qq')
    console.log('PASS: isolated login, playback routing, preview refusal, logout and restore')
  }finally{cp.stdin.end()}
}
run()
