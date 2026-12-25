import AVFoundation
import Foundation
import ImageIO
import Photos
import UIKit
import UserNotifications
import VideoToolbox

struct QueueItem: Codable {
  var id: String
  var link: String
  var platform: String
  var source: Int
  var title: String
  var thumb: String?
  var quality: String?
  var url: String
  var userAgent: String
  var referer: String
  /// loading, saving, needAudio, unsaved, done, failed
  var state: String
  var error: String?
  var audioUrl: String?
  /// Các bản thấp hơn, dùng khi iPhone không lưu được định dạng của bản đã chọn.
  var fallbacks: [String]?
  var note: String?
  /// Link ảnh gốc của bài đăng ảnh. Khi đó written và total đếm số ảnh, không phải byte.
  var photos: [String]?
  var written: Int64
  var total: Int64
  /// Phần tiếng tải riêng (YouTube).
  var audioWritten: Int64?
  var audioTotal: Int64?
  /// Đo từ file đã tải.
  var sound: Bool?
  var createdAt: Double
  var doneAt: Double?
}

/// Hàng chờ tải chạy bằng background URLSession: iOS tải tiếp cả khi app đã thoát,
/// rồi mở app ở nền để lưu video vào Ảnh. Mọi trạng thái chỉ được đụng tới trên `queue`.
final class DownloadQueue: NSObject, URLSessionDownloadDelegate {
  static let shared = DownloadQueue()
  static let sessionId = "com.trantan.taivideo.queue"
  private static let storeKey = "video-queue"

  private let queue = DispatchQueue(label: "video-queue")
  private var items: [QueueItem] = []
  private var listener: ((String) -> Void)?
  private var backgroundCompletion: (() -> Void)?
  private var eventsFinished = false
  private var pending = 0
  /// Chỉ đụng tới trên main thread.
  private var stay: UIBackgroundTaskIdentifier = .invalid
  private var active = false
  /// Thông báo gần nhất bị bỏ qua vì app đang mở.
  private var missed: (title: String, body: String, at: Date)?
  private var started = false
  private var lastEmit = Date.distantPast
  private var session: URLSession!

  private lazy var folder: URL = {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let url = base.appendingPathComponent("queue", isDirectory: true)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
  }()

  // MARK: - Khởi động

  func start() {
    queue.sync {
      guard !started else { return }
      started = true
      if let data = UserDefaults.standard.data(forKey: Self.storeKey),
        let saved = try? JSONDecoder().decode([QueueItem].self, from: data) {
        items = saved
      }
      let config = URLSessionConfiguration.background(withIdentifier: Self.sessionId)
      config.isDiscretionary = false
      config.sessionSendsLaunchEvents = true
      config.httpMaximumConnectionsPerHost = 3
      config.timeoutIntervalForResource = 6 * 3600
      let delegateQueue = OperationQueue()
      delegateQueue.maxConcurrentOperationCount = 1
      delegateQueue.underlyingQueue = queue
      session = URLSession(configuration: config, delegate: self, delegateQueue: delegateQueue)
    }
    let center = NotificationCenter.default
    center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: nil) { _ in
      self.queue.async { self.active = true }
    }
    center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
      // Xin iOS thêm khoảng 30 giây: video ngắn sẽ lưu xong và báo ngay, không phải chờ iOS gọi lại.
      self.endStay()
      self.stay = UIApplication.shared.beginBackgroundTask(withName: "downloads") { self.endStay() }
      self.queue.async {
        self.active = false
        self.endStayIfIdle()
      }
    }
    // Chờ iOS giao hết các sự kiện cũ rồi mới tìm những mục bị bỏ dở.
    queue.asyncAfter(deadline: .now() + 4) { self.reconcile() }
  }

  /// App sắp trả người dùng về app nguồn: từ đây báo bằng thông báo, kể cả mục vừa lưu xong.
  func leaving() {
    queue.async {
      self.active = false
      if let missed = self.missed, Date().timeIntervalSince(missed.at) < 6 {
        self.notify(missed.title, missed.body)
      }
      self.missed = nil
    }
  }

  private func endStay() {
    guard stay != .invalid else { return }
    UIApplication.shared.endBackgroundTask(stay)
    stay = .invalid
  }

  private func endStayIfIdle() {
    guard !items.contains(where: { $0.state == "loading" || $0.state == "saving" }) else { return }
    DispatchQueue.main.async { self.endStay() }
  }

  private func reconcile() {
    session.getAllTasks { tasks in
      self.queue.async {
        let running = Set(tasks.compactMap { $0.taskDescription.map { String($0.split(separator: "|")[0]) } })
        for item in self.items where !running.contains(item.id) {
          if item.state == "loading" {
            if self.exists(self.videoFile(item.id)) || self.hasAllPhotos(item) {
              self.advance(item.id)
            } else {
              self.fail(item.id, "Bị ngắt giữa chừng.")
            }
          } else if item.state == "saving", self.pending == 0 {
            self.advance(item.id)
          }
        }
      }
    }
  }

  // MARK: - Gọi từ JavaScript

  func setListener(_ value: ((String) -> Void)?) {
    queue.async { self.listener = value }
  }

  func setBackgroundCompletion(_ handler: @escaping () -> Void) {
    queue.async {
      self.backgroundCompletion = handler
      self.finishBackgroundIfIdle()
    }
  }

  func snapshot() -> String {
    queue.sync { encode() }
  }

  func add(json: String) {
    queue.async {
      guard let item = try? JSONDecoder().decode(QueueItem.self, from: Data(json.utf8)) else { return }
      self.items.append(item)
      // Giữ lịch sử ngắn để nhận ra link đã tải.
      let done = self.items.filter { $0.state == "done" }
      if done.count > 20 {
        let old = Set(done.prefix(done.count - 20).map { $0.id })
        self.items.removeAll { old.contains($0.id) }
      }
      if let photos = item.photos {
        for (index, url) in photos.enumerated() {
          self.download(url, id: item.id, kind: "photo\(index)", userAgent: item.userAgent, referer: item.referer)
        }
      } else {
        self.download(item.url, id: item.id, kind: "video", userAgent: item.userAgent, referer: item.referer)
      }
      self.changed()
    }
  }

  func addAudio(id: String, url: String, userAgent: String) {
    queue.async {
      guard let item = self.item(id) else { return }
      self.update(id) {
        $0.audioUrl = url
        $0.state = "loading"
        $0.error = nil
      }
      self.download(url, id: id, kind: "audio", userAgent: userAgent, referer: item.referer)
    }
  }

  func remove(id: String) {
    queue.async {
      self.cleanFiles(id)
      self.items.removeAll { $0.id == id }
      self.changed()
      self.session.getAllTasks { tasks in
        tasks.filter { $0.taskDescription?.hasPrefix(id + "|") == true }.forEach { $0.cancel() }
      }
    }
  }

  func retrySaves() {
    queue.async {
      for item in self.items where item.state == "unsaved" { self.advance(item.id) }
    }
  }

  // MARK: - Tải

  private func download(_ address: String, id: String, kind: String, userAgent: String, referer: String) {
    guard let url = URL(string: address) else { return fail(id, "Link tải không hợp lệ.") }
    var request = URLRequest(url: url)
    request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
    request.setValue(referer, forHTTPHeaderField: "Referer")
    let task = session.downloadTask(with: request)
    task.taskDescription = id + "|" + kind
    task.resume()
  }

  private func parts(_ task: URLSessionTask) -> (id: String, kind: String)? {
    let parts = (task.taskDescription ?? "").split(separator: "|").map(String.init)
    return parts.count == 2 ? (parts[0], parts[1]) : nil
  }

  func urlSession(
    _ session: URLSession, downloadTask: URLSessionDownloadTask,
    didWriteData bytesWritten: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64
  ) {
    guard let (id, kind) = parts(downloadTask), kind == "video" || kind == "audio",
      let index = items.firstIndex(where: { $0.id == id }) else { return }
    if kind == "audio" {
      items[index].audioWritten = totalBytesWritten
      items[index].audioTotal = max(0, totalBytesExpectedToWrite)
    } else {
      items[index].written = totalBytesWritten
      items[index].total = max(0, totalBytesExpectedToWrite)
    }
    if Date().timeIntervalSince(lastEmit) > 0.25 { emit() }
  }

  func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
    guard let (id, kind) = parts(downloadTask), let current = item(id), current.state != "failed" else { return }
    let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 200
    guard (200..<300).contains(status) else { return fail(id, "Trang tải trả lỗi \(status).", kind: kind) }

    if kind.hasPrefix("photo") {
      return receivePhoto(current, index: Int(kind.dropFirst(5)) ?? 0, from: location)
    }

    let handle = try? FileHandle(forReadingFrom: location)
    let head = (try? handle?.read(upToCount: 12)) ?? Data()
    try? handle?.close()
    let isMP4 = head.count >= 8 && String(decoding: head[4..<8], as: UTF8.self) == "ftyp"
    if kind == "video" && !isMP4 {
      return fail(id, "File nhận được không phải video MP4.")
    }
    let target = kind == "video" ? videoFile(id) : folder.appendingPathComponent(id + (isMP4 ? ".m4a" : ".mp3"))
    do {
      if exists(target) { try FileManager.default.removeItem(at: target) }
      try FileManager.default.moveItem(at: location, to: target)
    } catch {
      return fail(id, error.localizedDescription, kind: kind)
    }
    advance(id)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    guard let error = error as NSError?, let (id, kind) = parts(task) else { return }
    let stopped = error.code == NSURLErrorCancelled
    fail(id, stopped ? "Bị ngắt giữa chừng." : error.localizedDescription, kind: kind)
  }

  func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
    eventsFinished = true
    finishBackgroundIfIdle()
  }

  private func finishBackgroundIfIdle() {
    guard eventsFinished, pending == 0, let handler = backgroundCompletion else { return }
    backgroundCompletion = nil
    eventsFinished = false
    DispatchQueue.main.async(execute: handler)
  }

  // MARK: - Ghép tiếng và lưu vào Ảnh

  private func photoFile(_ id: String, _ index: Int) -> URL { folder.appendingPathComponent("\(id)-\(index).jpg") }

  private func photoCount(_ item: QueueItem) -> Int {
    (item.photos ?? []).indices.filter { exists(photoFile(item.id, $0)) }.count
  }

  private func hasAllPhotos(_ item: QueueItem) -> Bool {
    guard let photos = item.photos, !photos.isEmpty else { return false }
    return photoCount(item) == photos.count
  }

  private func receivePhoto(_ item: QueueItem, index: Int, from location: URL) {
    guard let source = CGImageSourceCreateWithURL(location as CFURL, nil), CGImageSourceGetCount(source) > 0 else {
      return fail(item.id, "File nhận được không phải ảnh.")
    }
    let target = photoFile(item.id, index)
    do {
      if exists(target) { try FileManager.default.removeItem(at: target) }
      try FileManager.default.moveItem(at: location, to: target)
    } catch {
      return fail(item.id, error.localizedDescription)
    }
    update(item.id) { $0.written = Int64(self.photoCount(item)) }
    if hasAllPhotos(item) { advance(item.id) }
  }

  private func advance(_ id: String) {
    if let item = item(id), let photos = item.photos {
      guard hasAllPhotos(item) else { return }
      return save(id, files: photos.indices.map { photoFile(id, $0) }, type: .photo)
    }
    guard let item = item(id), exists(videoFile(id)) else { return }
    let asset = AVURLAsset(url: videoFile(id))
    if let track = asset.tracks(withMediaType: .video).first {
      let size = track.naturalSize
      let side = max(min(size.width, size.height), max(size.width, size.height) * 9 / 16)
      let sound = !asset.tracks(withMediaType: .audio).isEmpty || item.audioUrl != nil
      update(id, quiet: true) {
        if side > 0 { $0.quality = Self.label(Int(side.rounded())) }
        $0.sound = sound
      }
      if let codec = Self.unplayable(track) {
        if useFallback(id) { return }
        return fail(id, "iPhone không phát được bản này (\(codec)). Hãy chọn bản MP4 1080p (H.264).")
      }
    } else if !asset.tracks(withMediaType: .audio).isEmpty {
      return fail(id, "File này chỉ có tiếng. Hãy bấm tải bản có hình trước.")
    }

    let silent = asset.tracks(withMediaType: .audio).isEmpty
    guard silent, item.platform == "youtube" else { return save(id, files: [videoFile(id)], type: .video) }

    let audio = ["m4a", "mp3"].map { folder.appendingPathComponent(id + "." + $0) }.first(where: exists)
    guard let audio else {
      if item.audioUrl == nil {
        update(id) { $0.state = "needAudio" }
        notify("Video chưa có tiếng", "Mở app để tải thêm âm thanh và ghép: \(Self.short(item.title))")
      }
      return
    }

    update(id) { $0.state = "saving" }
    let finished = begin()
    let output = folder.appendingPathComponent(id + "-merged.mp4")
    merge(video: videoFile(id), audio: audio, output: output) { message in
      self.queue.async {
        if let message {
          self.fail(id, "Không ghép được tiếng. \(message)")
        } else {
          self.save(id, files: [output], type: .video)
        }
        finished()
      }
    }
  }

  private func merge(video: URL, audio: URL, output: URL, done: @escaping (String?) -> Void) {
    if audio.pathExtension != "m4a" {
      // Chỉ AAC ghép thẳng được vào MP4: đổi MP3 sang M4A trước.
      let converted = audio.deletingPathExtension().appendingPathExtension("m4a")
      export(AVURLAsset(url: audio), AVAssetExportPresetAppleM4A, .m4a, converted) { message in
        if let message { return done(message) }
        self.merge(video: video, audio: converted, output: output, done: done)
      }
      return
    }
    let videoAsset = AVURLAsset(url: video)
    let audioAsset = AVURLAsset(url: audio)
    let mix = AVMutableComposition()
    guard let videoTrack = videoAsset.tracks(withMediaType: .video).first,
      let audioTrack = audioAsset.tracks(withMediaType: .audio).first,
      let newVideo = mix.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid),
      let newAudio = mix.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { return done("File tiếng không đọc được.") }
    do {
      let length = videoTrack.timeRange.duration
      try newVideo.insertTimeRange(CMTimeRange(start: .zero, duration: length), of: videoTrack, at: .zero)
      newVideo.preferredTransform = videoTrack.preferredTransform
      let audioLength = CMTimeMinimum(length, audioTrack.timeRange.duration)
      try newAudio.insertTimeRange(CMTimeRange(start: .zero, duration: audioLength), of: audioTrack, at: .zero)
    } catch {
      return done(error.localizedDescription)
    }
    export(mix, AVAssetExportPresetPassthrough, .mp4, output, done)
  }

  private func export(
    _ asset: AVAsset, _ preset: String, _ type: AVFileType, _ output: URL, _ done: @escaping (String?) -> Void
  ) {
    try? FileManager.default.removeItem(at: output)
    guard let job = AVAssetExportSession(asset: asset, presetName: preset) else {
      return done("iPhone không hỗ trợ định dạng này.")
    }
    job.outputURL = output
    job.outputFileType = type
    job.exportAsynchronously {
      done(job.status == .completed ? nil : (job.error?.localizedDescription ?? "Lỗi không rõ."))
    }
  }

  private func save(_ id: String, files: [URL], type: PHAssetResourceType) {
    update(id) { $0.state = "saving" }
    let finished = begin()
    let title = item(id)?.title ?? "Video"
    PHPhotoLibrary.shared().performChanges({
      for (index, file) in files.enumerated() {
        let options = PHAssetResourceCreationOptions()
        options.originalFilename = type == .photo
          ? Self.fileName(title, ending: " \(index + 1).jpg") : Self.fileName(title, ending: ".mp4")
        PHAssetCreationRequest.forAsset().addResource(with: type, fileURL: file, options: options)
      }
    }) { ok, error in
      self.queue.async {
        if ok {
          self.update(id) {
            $0.state = "done"
            $0.error = nil
            $0.doneAt = Date().timeIntervalSince1970 * 1000
          }
          self.cleanFiles(id)
          let left = self.items.filter { $0.state == "loading" || $0.state == "saving" }.count
          let what = type == .photo ? "\(files.count) ảnh" : "video"
          self.notify("Đã lưu \(what) vào Ảnh", Self.short(title) + (left > 0 ? "\nCòn \(left) mục đang tải." : ""))
        } else if (error as NSError?)?.code == 3302, self.useFallback(id) {
          // đang tải bản khác
        } else if (error as NSError?)?.code == 3302 {
          self.fail(id, "iPhone không lưu được định dạng của file này. Hãy chọn bản MP4 1080p.")
        } else {
          // Giữ file lại để lưu lần nữa khi mở app.
          self.update(id) {
            $0.state = "unsaved"
            $0.error = error?.localizedDescription ?? "Không lưu được vào Ảnh."
          }
          self.notify("Chưa lưu được vào Ảnh", "Mở app để lưu lại: \(Self.short(title))")
        }
        finished()
      }
    }
  }

  /// Tên định dạng khi iPhone này không phát được, nil khi phát tốt. Kiểm tra trước khi lưu vào Ảnh.
  private static func unplayable(_ track: AVAssetTrack) -> String? {
    for entry in track.formatDescriptions {
      let format = entry as! CMFormatDescription
      switch CMFormatDescriptionGetMediaSubType(format) {
      case kCMVideoCodecType_H264, kCMVideoCodecType_HEVC: continue
      case kCMVideoCodecType_VP9: return "VP9"
      case kCMVideoCodecType_AV1:
        if !VTIsHardwareDecodeSupported(kCMVideoCodecType_AV1) { return "AV1" }
      default:
        if !track.isDecodable { return "định dạng lạ" }
      }
    }
    return nil
  }

  /// Đổi sang bản khác của cùng video. Trả false khi không còn bản nào.
  private func useFallback(_ id: String) -> Bool {
    guard let item = item(id), let fallbacks = item.fallbacks, let next = fallbacks.first else { return false }
    cleanFiles(id)
    update(id) {
      $0.state = "loading"
      $0.url = next
      $0.fallbacks = Array(fallbacks.dropFirst())
      $0.note = "iPhone không phát được bản \(item.quality ?? "cao nhất"), đã đổi bản khác"
      $0.written = 0
      $0.total = 0
    }
    download(next, id: id, kind: "video", userAgent: item.userAgent, referer: item.referer)
    return true
  }

  /// Giữ app thức tới khi việc ghép hoặc lưu xong. Gọi closure trả về đúng một lần.
  private func begin() -> () -> Void {
    pending += 1
    var token: UIBackgroundTaskIdentifier = .invalid
    token = UIApplication.shared.beginBackgroundTask(withName: "save-video") {
      UIApplication.shared.endBackgroundTask(token)
      token = .invalid
    }
    return {
      self.pending -= 1
      self.finishBackgroundIfIdle()
      DispatchQueue.main.async {
        if token != .invalid { UIApplication.shared.endBackgroundTask(token) }
        token = .invalid
      }
    }
  }

  // MARK: - Tiện ích

  static func short(_ text: String) -> String {
    text.count > 60 ? String(text.prefix(59)) + "…" : text
  }

  static func label(_ side: Int) -> String {
    side >= 2100 ? "4K" : side >= 1400 ? "2K" : "\(side)p"
  }

  /// Tên file giống caption và hashtag của bài đăng, bỏ ký tự cấm và giữ dưới 255 byte.
  static func fileName(_ title: String, ending: String) -> String {
    let banned = CharacterSet(charactersIn: "/\\:").union(.newlines)
    var name = title.components(separatedBy: banned).filter { !$0.isEmpty }.joined(separator: " ")
      .trimmingCharacters(in: CharacterSet(charactersIn: ". "))
    while name.utf8.count > 230 { name.removeLast() }
    return (name.isEmpty ? "Video" : name) + ending
  }

  private func videoFile(_ id: String) -> URL { folder.appendingPathComponent(id + ".mp4") }
  private func exists(_ url: URL) -> Bool { FileManager.default.fileExists(atPath: url.path) }
  private func item(_ id: String) -> QueueItem? { items.first { $0.id == id } }

  private func cleanFiles(_ id: String) {
    for name in [".mp4", ".m4a", ".mp3", "-merged.mp4"] {
      try? FileManager.default.removeItem(at: folder.appendingPathComponent(id + name))
    }
    for index in (item(id)?.photos ?? []).indices {
      try? FileManager.default.removeItem(at: photoFile(id, index))
    }
  }

  private func update(_ id: String, quiet: Bool = false, _ change: (inout QueueItem) -> Void) {
    guard let index = items.firstIndex(where: { $0.id == id }) else { return }
    change(&items[index])
    if !quiet { changed() }
  }

  private func fail(_ id: String, _ message: String, kind: String = "video") {
    guard let item = item(id), item.state != "done", item.state != "failed" else { return }
    if kind == "audio" {
      update(id) {
        $0.state = "needAudio"
        $0.audioUrl = nil
        $0.error = message
      }
      return
    }
    update(id) {
      $0.state = "failed"
      $0.error = message
    }
    cleanFiles(id)
    notify("Chưa tải được", "Mở app để thử lại: \(Self.short(item.title))")
  }

  private func notify(_ title: String, _ body: String) {
    if active {
      missed = (title, body, Date())
      return
    }
    let content = UNMutableNotificationContent()
    content.title = title
    // Biểu ngữ nhỏ ở đầu màn hình: caption dài được cắt ngắn.
    content.body = body
    content.sound = .default
    // Trễ một giây để app kịp rời màn hình: iOS không hiện thông báo của app đang mở.
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)
    UNUserNotificationCenter.current().add(
      UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: trigger))
  }

  private func encode() -> String {
    (try? JSONEncoder().encode(items)).map { String(decoding: $0, as: UTF8.self) } ?? "[]"
  }

  private func changed() {
    if let data = try? JSONEncoder().encode(items) { UserDefaults.standard.set(data, forKey: Self.storeKey) }
    emit()
    endStayIfIdle()
  }

  private func emit() {
    lastEmit = Date()
    listener?(encode())
  }
}
