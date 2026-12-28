const path=require('node:path')
const dir=path.resolve(__dirname,'../../cocomusic')
const esbuild=require(dir+'/node_modules/esbuild')
esbuild.build({
  entryPoints:[__dirname+'/worker.ts'], platform:'node', target:'node22', format:'cjs',
  bundle:true, outfile:'build/catalog.cjs', alias:{catalog:dir+'/src/server/music'},
  plugins:[{name:'session',setup(build){
    build.onResolve({filter:/^\.\.\/session$/},()=>({path:__dirname+'/memory.ts'}))
  }}],metafile:true
}).then(result=>{
 if(Object.keys(result.metafile.inputs).some(k=>k.endsWith('/music/session.ts'))) throw Error("unexpected file storage")
})
