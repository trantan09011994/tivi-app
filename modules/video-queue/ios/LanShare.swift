import Foundation
import Network
import Photos
import UIKit
import UniformTypeIdentifiers

/// Gửi và nhận file với app Tải Video PC trong cùng Wi-Fi (cổng 53318, HTTP thường).
///   GET  /hello?name=&kind=pc|iphone   -> {"app":"taivideo","kind":"iphone","name":"..."}
///   POST /file?name=&size=&i=&n=&from=  thân là nội dung file (Content-Length) -> {"ok":true}
/// Chỉ chạy khi app đang mở: iOS không cho app nhận kết nối khi ở nền.
final class LanShare: NSObject, URLSessionTaskDelegate {
  static let shared = LanShare()
  static let port: UInt16 = 53318
  private static let nameKey = "lanName"

  struct Peer: Codable {
    var ip: String
    var name: String
    var seen: Double
  }

  struct Transfer: Codable {
    var dir: String  // "in" hoặc "out"
    var who: String
    var index: Int
    var count: Int
    var file: String
    var done: Int64
    var total: Int64
    var speed: Double
    var finished: Bool
    var error: String?
  }

  private let q = DispatchQueue(label: "lan-share")
  private var listener: NWListener?
  private var peers: [String: Peer] = [:]
  private var transfer: Transfer?
  private var started = Date()
  private var listenerFn: ((String) -> Void)?
  private var lastEmit = Date.distantPast
  private var scanTimer: DispatchSourceTimer?
  private var running = false
  private var scanning = false

  // Gửi đi
  private var outbox: [(url: URL, name: String)] = []
  private var sent: [Int: Int64] = [:]
  private var sendTotal: Int64 = 0
  private var sendDone = 0
  private var sendFailed = 0
  private var sendPeer: Peer?
  private var tasks: [URLSessionTask] = []
  private lazy var upload: URLSession = {
    let c = URLSessionConfiguration.default
    c.timeoutIntervalForRequest = 120
    c.httpMaximumConnectionsPerHost = 3
    return URLSession(configuration: c, delegate: self, delegateQueue: nil)
  }()
  private lazy var probe: URLSession = {
    let c = URLSessionConfiguration.ephemeral
    c.timeoutIntervalForRequest = 1.5
    c.timeoutIntervalForResource = 2
    c.httpMaximumConnectionsPerHost = 2
    return URLSession(configuration: c)
  }()

  var name: String {
    get { UserDefaults.standard.string(forKey: Self.nameKey) ?? "iPhone" }
    set {
      let clean = newValue.trimmingCharacters(in: .whitespacesAndNewlines)
      UserDefaults.standard.set(clean.isEmpty ? nil : String(clean.prefix(40)), forKey: Self.nameKey)
      q.async { self.emit(force: true) }
    }
  }

  func setListener(_ fn: ((String) -> Void)?) { q.async { self.listenerFn = fn } }

  // MARK: Bật, tắt

  func start() {
    q.async {
      guard !self.running else { return }
      self.running = true
      self.listen()
      let timer = DispatchSource.makeTimerSource(queue: self.q)
      timer.schedule(deadline: .now(), repeating: 3)
      timer.setEventHandler { self.discover() }
      timer.resume()
      self.scanTimer = timer
      self.emit(force: true)
    }
  }

  func stop() {
    q.async {
      self.running = false
      self.scanTimer?.cancel()
      self.scanTimer = nil
      self.listener?.cancel()
      self.listener = nil
    }
  }

  private func listen() {
    guard listener == nil else { return }
    do {
      let params = NWParameters.tcp
      params.allowLocalEndpointReuse = true
      let l = try NWListener(using: params, on: NWEndpoint.Port(rawValue: Self.port)!)
      l.newConnectionHandler = { [weak self] conn in self?.accept(conn) }
      l.stateUpdateHandler = { [weak self] state in
        guard let self else { return }
        if case .failed = state {
          self.q.asyncAfter(deadline: .now() + 2) {
            self.listener?.cancel()
            self.listener = nil
            if self.running { self.listen() }
          }
        }
      }
      l.start(queue: q)
      listener = l
    } catch {
      q.asyncAfter(deadline: .now() + 3) { if self.running { self.listen() } }
    }
  }

  // MARK: Tìm PC

  private static func ownAddress() -> (ip: String, prefix: String)? {
    var list: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&list) == 0, let first = list else { return nil }
    defer { freeifaddrs(list) }
    var found: (ip: String, prefix: String)?
    for ptr in sequence(first: first, next: { $0.pointee.ifa_next }) {
      let ifa = ptr.pointee
      guard let addr = ifa.ifa_addr, addr.pointee.sa_family == UInt8(AF_INET) else { continue }
      let name = String(cString: ifa.ifa_name)
      guard name.hasPrefix("en") else { continue }
      var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      guard getnameinfo(addr, socklen_t(addr.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
      let ip = String(cString: host)
      if ip.hasPrefix("169.254") { continue }
      let parts = ip.split(separator: ".")
      guard parts.count == 4 else { continue }
      found = (ip: ip, prefix: parts.prefix(3).joined(separator: ".") + ".")
      if name == "en0" { break }
    }
    return found
  }

  private func helloURL(_ ip: String) -> URL? {
    var c = URLComponents()
    c.scheme = "http"
    c.host = ip
    c.port = Int(Self.port)
    c.path = "/hello"
    c.queryItems = [URLQueryItem(name: "kind", value: "iphone"), URLQueryItem(name: "name", value: name)]
    return c.url
  }

  private func hello(_ ip: String, done: @escaping (String?) -> Void) {
    guard let url = helloURL(ip) else { return done(nil) }
    probe.dataTask(with: url) { data, response, _ in
      guard (response as? HTTPURLResponse)?.statusCode == 200, let data,
        let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        json["app"] as? String == "taivideo", json["kind"] as? String == "pc"
      else { return done(nil) }
      done(json["name"] as? String ?? "Máy tính")
    }.resume()
  }

  /// Hỏi lại các PC đã biết; chưa biết PC nào thì quét cả mạng /24.
  private func discover() {
    guard running, !scanning else { return }
    let known = Array(peers.keys)
    if !known.isEmpty {
      for ip in known {
        hello(ip) { name in
          self.q.async {
            if let name { self.seen(ip, name) } else if Date().timeIntervalSince1970 - (self.peers[ip]?.seen ?? 0) > 12 {
              self.peers[ip] = nil
              self.emit(force: true)
            }
          }
        }
      }
      return
    }
    guard let me = Self.ownAddress() else { return }
    scanning = true
    let group = DispatchGroup()
    for i in 1...254 {
      let ip = me.prefix + String(i)
      if ip == me.ip { continue }
      group.enter()
      hello(ip) { name in
        if let name { self.q.async { self.seen(ip, name) } }
        group.leave()
      }
    }
    group.notify(queue: q) { self.scanning = false }
  }

  private func seen(_ ip: String, _ name: String) {
    let isNew = peers[ip] == nil || peers[ip]?.name != name
    peers[ip] = Peer(ip: ip, name: name, seen: Date().timeIntervalSince1970)
    if isNew { emit(force: true) }
  }

  // MARK: Nhận

  private final class Incoming {
    let conn: NWConnection
    var head = Data()
    var target = ""
    var method = ""
    var length: Int64 = 0
    var got: Int64 = 0
    var file: FileHandle?
    var path: URL?
    var query: [String: String] = [:]
    init(_ conn: NWConnection) { self.conn = conn }
  }

  private func accept(_ conn: NWConnection) {
    let item = Incoming(conn)
    conn.stateUpdateHandler = { state in
      if case .failed = state { conn.cancel() }
    }
    conn.start(queue: q)
    readMore(item)
  }

  private static func ip(of conn: NWConnection) -> String {
    if case .hostPort(let host, _) = conn.endpoint {
      var s = "\(host)"
      if let i = s.firstIndex(of: "%") { s = String(s[..<i]) }
      return s.replacingOccurrences(of: "::ffff:", with: "")
    }
    return ""
  }

  private func readMore(_ item: Incoming) {
    item.conn.receive(minimumIncompleteLength: 1, maximumLength: 1 << 20) { data, _, complete, error in
      if let data, !data.isEmpty {
        if item.file == nil && item.target.isEmpty {
          item.head.append(data)
          guard let end = item.head.range(of: Data("\r\n\r\n".utf8)) else {
            if item.head.count > 65536 { item.conn.cancel() } else { self.readMore(item) }
            return
          }
          let rest = item.head.subdata(in: end.upperBound..<item.head.count)
          self.begin(item, head: String(decoding: item.head.subdata(in: 0..<end.lowerBound), as: UTF8.self))
          if item.file != nil {
            if !rest.isEmpty { self.store(item, rest) }
          } else {
            return  // đã trả lời
          }
        } else if item.file != nil {
          self.store(item, data)
        }
      }
      if item.file != nil, item.got >= item.length {
        return self.finish(item)
      }
      if complete || error != nil {
        if item.file != nil { self.abort(item, "Mất kết nối khi đang nhận") } else { item.conn.cancel() }
        return
      }
      self.readMore(item)
    }
  }

  private func reply(_ item: Incoming, _ code: Int, _ body: String) {
    let data = Data(body.utf8)
    let head = "HTTP/1.1 \(code) \(code == 200 ? "OK" : "Error")\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: \(data.count)\r\nConnection: close\r\n\r\n"
    item.conn.send(content: Data(head.utf8) + data, completion: .contentProcessed { _ in item.conn.cancel() })
  }

  private static func json(_ s: String) -> String {
    let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
    let text = String(decoding: data, as: UTF8.self)
    return String(text.dropFirst().dropLast())
  }

  private func begin(_ item: Incoming, head: String) {
    let lines = head.components(separatedBy: "\r\n")
    let first = lines.first?.split(separator: " ") ?? []
    guard first.count >= 2 else { return reply(item, 400, "{}") }
    item.method = String(first[0])
    item.target = String(first[1])
    var headers: [String: String] = [:]
    for line in lines.dropFirst() {
      guard let c = line.firstIndex(of: ":") else { continue }
      headers[line[..<c].trimmingCharacters(in: .whitespaces).lowercased()] = line[line.index(after: c)...].trimmingCharacters(in: .whitespaces)
    }
    let parts = URLComponents(string: item.target)
    for qi in parts?.queryItems ?? [] { item.query[qi.name] = qi.value ?? "" }
    let path = parts?.path ?? ""
    let ip = Self.ip(of: item.conn)

    if path == "/hello" {
      if item.query["kind"] == "pc" { seen(ip, item.query["name"] ?? "Máy tính") }
      return reply(item, 200, "{\"app\":\"taivideo\",\"kind\":\"iphone\",\"name\":\(Self.json(name))}")
    }
    guard item.method == "POST", path == "/file", let length = Int64(headers["content-length"] ?? "") else {
      return reply(item, 404, "{\"ok\":false}")
    }
    item.length = length
    if let from = item.query["from"] { seen(ip, from) }
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("lan-in", isDirectory: true)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = folder.appendingPathComponent(UUID().uuidString)
    FileManager.default.createFile(atPath: file.path, contents: nil)
    item.path = file
    item.file = try? FileHandle(forWritingTo: file)
    if item.file == nil { return reply(item, 500, "{\"ok\":false}") }
    started = Date()
    transfer = Transfer(
      dir: "in", who: item.query["from"] ?? "Máy tính", index: Int(item.query["i"] ?? "1") ?? 1,
      count: Int(item.query["n"] ?? "1") ?? 1, file: item.query["name"] ?? "file", done: 0, total: length, speed: 0,
      finished: false, error: nil)
    emit(force: true)
  }

  private func store(_ item: Incoming, _ data: Data) {
    item.file?.write(data)
    item.got += Int64(data.count)
    if var t = transfer, t.dir == "in" {
      t.done = item.got
      t.speed = Double(item.got) / max(Date().timeIntervalSince(started), 0.2)
      transfer = t
      emit()
    }
  }

  private func abort(_ item: Incoming, _ why: String) {
    try? item.file?.close()
    item.file = nil
    if let p = item.path { try? FileManager.default.removeItem(at: p) }
    transfer?.error = why
    transfer?.finished = true
    emit(force: true)
    item.conn.cancel()
  }

  private static func unique(_ name: String, in folder: URL) -> URL {
    var clean = name.replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: ":", with: "_")
    if clean.trimmingCharacters(in: .whitespaces).isEmpty { clean = "file" }
    var url = folder.appendingPathComponent(clean)
    let stem = (clean as NSString).deletingPathExtension
    let ext = (clean as NSString).pathExtension
    var n = 2
    while FileManager.default.fileExists(atPath: url.path) {
      url = folder.appendingPathComponent(ext.isEmpty ? "\(stem) (\(n))" : "\(stem) (\(n)).\(ext)")
      n += 1
    }
    return url
  }

  private func finish(_ item: Incoming) {
    try? item.file?.close()
    item.file = nil
    guard let tmp = item.path else { return reply(item, 500, "{}") }
    let name = item.query["name"] ?? "file"
    let ext = (name as NSString).pathExtension
    let type = UTType(filenameExtension: ext)
    let kind: PHAssetResourceType? =
      type?.conforms(to: .image) == true ? .photo : type?.conforms(to: .movie) == true ? .video : nil

    let done: (Bool, String) -> Void = { ok, place in
      self.q.async {
        if var t = self.transfer {
          t.done = t.total
          t.finished = t.index >= t.count
          t.file = name + place
          self.transfer = t
        }
        self.emit(force: true)
        self.reply(item, ok ? 200 : 500, ok ? "{\"ok\":true}" : "{\"ok\":false}")
      }
    }

    let toFiles: () -> Void = {
      let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
      let target = Self.unique(name, in: docs)
      do {
        try FileManager.default.moveItem(at: tmp, to: target)
        done(true, "  ·  trong app Tệp")
      } catch {
        try? FileManager.default.removeItem(at: tmp)
        done(false, "")
      }
    }

    guard let kind else { return toFiles() }
    // File cần đuôi đúng để Ảnh nhận ra định dạng.
    let named = tmp.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + "." + ext)
    try? FileManager.default.moveItem(at: tmp, to: named)
    PHPhotoLibrary.shared().performChanges({
      let options = PHAssetResourceCreationOptions()
      options.originalFilename = name
      PHAssetCreationRequest.forAsset().addResource(with: kind, fileURL: named, options: options)
    }) { ok, _ in
      if ok {
        try? FileManager.default.removeItem(at: named)
        done(true, "  ·  trong Ảnh")
      } else {
        // Ảnh không nhận (định dạng lạ): cất vào app Tệp.
        try? FileManager.default.moveItem(at: named, to: tmp)
        self.q.async { toFiles() }
      }
    }
  }

  // MARK: Gửi lên PC

  func send(paths: [String], names: [String]) {
    q.async {
      guard let peer = self.peers.values.sorted(by: { $0.seen > $1.seen }).first else {
        self.transfer = Transfer(dir: "out", who: "", index: 0, count: paths.count, file: "", done: 0, total: 0, speed: 0, finished: true, error: "Chưa thấy máy tính. Mở app Tải Video trên PC.")
        return self.emit(force: true)
      }
      var files: [(url: URL, name: String)] = []
      for (i, p) in paths.enumerated() {
        let url = p.hasPrefix("file://") ? URL(string: p) ?? URL(fileURLWithPath: p) : URL(fileURLWithPath: p)
        files.append((url: url, name: i < names.count && !names[i].isEmpty ? names[i] : url.lastPathComponent))
      }
      self.outbox = files
      self.sendPeer = peer
      self.sent = [:]
      self.sendDone = 0
      self.sendFailed = 0
      self.sendTotal = files.reduce(Int64(0)) { sum, f in
        sum + ((try? FileManager.default.attributesOfItem(atPath: f.0.path)[.size] as? NSNumber)?.int64Value ?? 0)
      }
      self.started = Date()
      self.tasks = []
      for (index, file) in files.enumerated() {
        var c = URLComponents()
        c.scheme = "http"
        c.host = peer.ip
        c.port = Int(Self.port)
        c.path = "/file"
        let size = (try? FileManager.default.attributesOfItem(atPath: file.0.path)[.size] as? NSNumber)?.int64Value ?? 0
        c.queryItems = [
          URLQueryItem(name: "name", value: file.1), URLQueryItem(name: "size", value: String(size)),
          URLQueryItem(name: "i", value: String(index + 1)), URLQueryItem(name: "n", value: String(files.count)),
          URLQueryItem(name: "from", value: self.name),
        ]
        guard let url = c.url else { continue }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        let task = self.upload.uploadTask(with: request, fromFile: file.0) { _, response, error in
          self.q.async {
            if error == nil, (response as? HTTPURLResponse)?.statusCode == 200 { self.sendDone += 1 } else { self.sendFailed += 1 }
            self.progressOut()
          }
        }
        task.taskDescription = String(index)
        self.tasks.append(task)
        task.resume()
      }
      self.progressOut()
    }
  }

  func cancel() {
    q.async {
      self.tasks.forEach { $0.cancel() }
      self.tasks = []
      self.transfer?.finished = true
      self.transfer?.error = "Đã dừng"
      self.emit(force: true)
    }
  }

  private func progressOut() {
    guard let peer = sendPeer else { return }
    let done = sent.values.reduce(0, +)
    let finished = sendDone + sendFailed >= outbox.count
    transfer = Transfer(
      dir: "out", who: peer.name, index: min(sendDone + sendFailed + 1, outbox.count), count: outbox.count,
      file: outbox.isEmpty ? "" : outbox[min(sendDone + sendFailed, outbox.count - 1)].name, done: finished ? sendTotal : done,
      total: sendTotal, speed: Double(done) / max(Date().timeIntervalSince(started), 0.2), finished: finished,
      error: finished && sendFailed > 0 ? "Lỗi \(sendFailed)/\(outbox.count) file" : nil)
    if finished { tasks = [] }
    emit(force: finished)
  }

  func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64, totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
    q.async {
      guard let i = Int(task.taskDescription ?? "") else { return }
      self.sent[i] = totalBytesSent
      self.progressOut()
    }
  }

  // MARK: Báo cho JS

  func snapshot() -> String {
    q.sync { encode() }
  }

  private func encode() -> String {
    struct State: Codable {
      var name: String
      var peers: [Peer]
      var transfer: Transfer?
    }
    let state = State(name: name, peers: peers.values.sorted { $0.name < $1.name }, transfer: transfer)
    return (try? JSONEncoder().encode(state)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
  }

  private func emit(force: Bool = false) {
    guard force || Date().timeIntervalSince(lastEmit) > 0.2 else { return }
    lastEmit = Date()
    let json = encode()
    listenerFn?(json)
  }
}
