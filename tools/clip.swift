// usage: clip <in> <out.mp4> <start s> <duration s> <maxPixels> <bitrate bps> [poster.jpg]
// Cuts a silent H.264 MP4 (plays in every browser), scaled so the long edge is at most maxPixels.
// Optionally writes a poster frame. Prints the output size as WIDTHxHEIGHT.
import AVFoundation
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let src = URL(fileURLWithPath: a[1]), dst = URL(fileURLWithPath: a[2])
let start = Double(a[3])!, dur = Double(a[4])!, maxPx = Double(a[5])!, bitrate = Int(a[6])!
try? FileManager.default.removeItem(at: dst)

let asset = AVURLAsset(url: src)
let sem = DispatchSemaphore(value: 0)
var track: AVAssetTrack!
var natural = CGSize.zero
var transform = CGAffineTransform.identity
Task {
    track = try! await asset.loadTracks(withMediaType: .video).first!
    natural = try! await track.load(.naturalSize)
    transform = try! await track.load(.preferredTransform)
    sem.signal()
}
sem.wait()

let scale = min(1, maxPx / max(natural.width, natural.height))
let w = Int((natural.width * scale / 2).rounded()) * 2
let h = Int((natural.height * scale / 2).rounded()) * 2

let reader = try AVAssetReader(asset: asset)
reader.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600),
                               duration: CMTime(seconds: dur, preferredTimescale: 600))
let out = AVAssetReaderTrackOutput(track: track, outputSettings: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
reader.add(out)

let writer = try AVAssetWriter(outputURL: dst, fileType: .mp4)
writer.shouldOptimizeForNetworkUse = true
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: w, AVVideoHeightKey: h,
    AVVideoScalingModeKey: AVVideoScalingModeResizeAspectFill,
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitrate,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: 30,
    ],
])
input.transform = transform
input.expectsMediaDataInRealTime = false
writer.add(input)

reader.startReading()
writer.startWriting()
writer.startSession(atSourceTime: CMTime(seconds: start, preferredTimescale: 600))
let q = DispatchQueue(label: "w")
input.requestMediaDataWhenReady(on: q) {
    while input.isReadyForMoreMediaData {
        if let buf = out.copyNextSampleBuffer() { input.append(buf) }
        else { input.markAsFinished(); writer.finishWriting { sem.signal() }; return }
    }
}
sem.wait()
if writer.status != .completed { print("ERROR", writer.error ?? "", reader.error ?? ""); exit(1) }

if a.count > 7 {
    let g = AVAssetImageGenerator(asset: asset)
    g.appliesPreferredTrackTransform = true
    g.maximumSize = CGSize(width: 1920, height: 1920)
    g.requestedTimeToleranceBefore = .zero
    g.requestedTimeToleranceAfter = .zero
    let img = try g.copyCGImage(at: CMTime(seconds: start + 0.5, preferredTimescale: 600), actualTime: nil)
    let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[7]) as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(d, img, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
    CGImageDestinationFinalize(d)
}
let shown = transform.a == 0 ? (h, w) : (w, h)
print("\(shown.0)x\(shown.1)")
