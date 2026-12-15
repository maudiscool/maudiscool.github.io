// usage: photo <in> <out.jpg> <maxPixels, 0 = original size> <quality 0-1>
// Writes an upright JPEG without EXIF/GPS metadata (keeps the colour profile).
// Prints the output size as WIDTHxHEIGHT.
import Foundation
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as! [CFString: Any]
let w = props[kCGImagePropertyPixelWidth] as! Int, h = props[kCGImagePropertyPixelHeight] as! Int
let requested = Int(a[3])!
let maxPx = requested == 0 ? max(w, h) : min(requested, max(w, h))
let img = CGImageSourceCreateThumbnailAtIndex(src, 0, [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceThumbnailMaxPixelSize: maxPx,
    kCGImageSourceCreateThumbnailWithTransform: true,
] as CFDictionary)!
let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[2]) as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dst, img, [kCGImageDestinationLossyCompressionQuality: Double(a[4])!] as CFDictionary)
guard CGImageDestinationFinalize(dst) else { print("ERROR writing \(a[2])"); exit(1) }
print("\(img.width)x\(img.height)")
