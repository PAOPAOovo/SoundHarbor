import AppKit
let folder=URL(fileURLWithPath:"build/AppIcon.iconset")
try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
for size in [16,32,128,256,512] {
    for scale in [1,2]{
        let n=size*scale
        let bitmap=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:bitmap)
        let g=NSGraphicsContext.current!.cgContext
        g.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
        g.saveGState()
        g.setShadow(offset:CGSize(width:0,height:-18),blur:28,color:NSColor.black.withAlphaComponent(0.22).cgColor)
        let box=NSBezierPath(roundedRect:CGRect(x:100,y:100,width:824,height:824),xRadius:202,yRadius:202)
        NSColor(srgbRed:0.98,green:0.96,blue:0.9,alpha:1).setFill();box.fill()
        g.restoreGState()
        func circle(_ r:CGFloat)->NSBezierPath{
            NSBezierPath(ovalIn:CGRect(x:512-r,y:512-r,width:r*2,height:r*2))
        }
        let vinyl=circle(345)
        NSGradient(colors:[NSColor(white:0.045,alpha:1),NSColor(white:0.23,alpha:1),NSColor(white:0.065,alpha:1),NSColor(white:0.17,alpha:1)])!.draw(in:vinyl,angle:-63)
        for i in 0..<30{
            let ring=circle(331-CGFloat(i)*6.2)
            ring.lineWidth=i%6==0 ? 3.2:1.2
            NSColor.white.withAlphaComponent(i%6==0 ? 0.16:0.07).setStroke()
            ring.stroke()
        }
        NSColor(srgbRed:0.93,green:0.31,blue:0.10,alpha:1).setFill();circle(139).fill()
        NSColor(white:0.98,alpha:1).setFill();circle(31).fill()
        NSGraphicsContext.restoreGraphicsState()
        let name="icon_\(size)x\(size)"+(scale==2 ? "@2x":"")+".png"
        try bitmap.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent(name))
    }
}
