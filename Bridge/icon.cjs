const fs=require("node:fs")
function chunk(name,data){
 const header=Buffer.alloc(8)
 header.write(name)
 header.writeUInt32BE(data.length+8,4)
 return Buffer.concat([header,data])
}
const sizes={icp4:"16x16",icp5:"32x32",ic07:"128x128",ic08:"256x256",ic09:"512x512",ic10:"512x512@2x",ic11:"16x16@2x",ic12:"32x32@2x",ic13:"128x128@2x",ic14:"256x256@2x"}
const chunks=Object.entries(sizes).map(([key,name])=>chunk(key,fs.readFileSync('build/AppIcon.iconset/icon_'+name+'.png')))
fs.writeFileSync(process.argv[2],chunk("icns",Buffer.concat(chunks)))
