import Vision
import CoreGraphics
import Foundation
let a = CommandLine.arguments
let r = VNRecognizeTextRequest()
try! VNImageRequestHandler(url: URL(fileURLWithPath: a[1])).perform([r])
let b = CGDisplayBounds(CGMainDisplayID())
for o in r.results ?? [] {
  guard let t = o.topCandidates(1).first, let q = t.string.range(of: a[2]), let x = try? t.boundingBox(for: q) else { continue }
  let c = x.boundingBox
  print("\(Int(c.midX * b.width)),\(Int((1 - c.midY) * b.height))"); exit(0)
}
print("NOTFOUND")
