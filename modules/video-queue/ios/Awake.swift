import AVFoundation
import UIKit

/// Giữ app chạy khi người dùng sang app khác trong lúc trang tải dựng bản 1080p (hơn 30 giây iOS cho sẵn):
/// phát một đoạn im lặng, trộn chung nên không ngắt nhạc hay video của app khác. Chỉ dùng cho app cài riêng.
/// Audio session là của chung với tivi và Xem phim: chỉ đổi lúc app sắp rời màn hình, và trả lại khi app hiện lại.
/// Chỉ đụng tới trên main thread.
final class Awake {
  static let shared = Awake()
  /// Quá lâu thì thôi giữ, khỏi tốn pin.
  private static let limit: TimeInterval = 15 * 60
  private typealias Setup = (category: AVAudioSession.Category, mode: AVAudioSession.Mode, options: AVAudioSession.CategoryOptions)
  private var holding = false
  private var player: AVAudioPlayer?
  /// Cách đặt audio session trước khi bị đổi, chờ trả lại.
  private var before: Setup?
  private var observers: [NSObjectProtocol] = []
  private var stopTimer: Timer?

  /// Bắt đầu chờ. Khi app còn trên màn hình thì chưa phát gì, chưa đụng audio session.
  func hold() {
    guard !holding else { return }
    holding = true
    watch()
    stopTimer = Timer.scheduledTimer(withTimeInterval: Self.limit, repeats: false) { [weak self] _ in self?.release() }
    if UIApplication.shared.applicationState != .active { play() }
  }

  /// Hết chờ. App đang ở nền thì để tới lúc hiện lại mới trả audio session, kẻo ngắt tiếng của app khác.
  func release() {
    holding = false
    stopTimer?.invalidate()
    stopTimer = nil
    silencePlayer()
    if UIApplication.shared.applicationState == .active { restore() }
  }

  private func watch() {
    guard observers.isEmpty else { return }
    let center = NotificationCenter.default
    // Đặt trước khi app xuống nền: từ nền iOS thường không cho bắt đầu phát.
    observers.append(center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
      self?.play()
    })
    observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
      self?.silencePlayer()
      self?.restore()
    })
    // Cuộc gọi, báo thức làm ngắt: xong thì phát lại.
    observers.append(center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
      let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap { AVAudioSession.InterruptionType(rawValue: $0) }
      if type == .ended, UIApplication.shared.applicationState != .active { self?.play() }
    })
  }

  private func play() {
    guard holding else { return }
    let session = AVAudioSession.sharedInstance()
    if !isOurs(session) {
      let old: Setup = (session.category, session.mode, session.categoryOptions)
      do {
        try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        before = old
      } catch {
        return
      }
    }
    try? session.setActive(true)
    if player == nil {
      player = try? AVAudioPlayer(data: Self.silence())
      player?.numberOfLoops = -1
    }
    player?.play()
  }

  private func silencePlayer() {
    player?.stop()
    player = nil
  }

  /// Chỉ trả lại khi audio session vẫn đúng như lúc mình đặt: tivi hay Xem phim đã tự đặt lại thì thôi.
  private func restore() {
    if let before {
      let session = AVAudioSession.sharedInstance()
      if isOurs(session) { try? session.setCategory(before.category, mode: before.mode, options: before.options) }
      self.before = nil
    }
    if !holding {
      observers.forEach { NotificationCenter.default.removeObserver($0) }
      observers = []
    }
  }

  private func isOurs(_ session: AVAudioSession) -> Bool {
    session.category == .playback && session.mode == .default && session.categoryOptions == [.mixWithOthers]
  }

  /// WAV 1 giây, 8 kHz, 16 bit, một kênh, toàn số 0.
  private static func silence() -> Data {
    let bytes = 16_000
    var data = Data()
    func text(_ s: String) { data.append(contentsOf: s.utf8) }
    func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { data.append(contentsOf: $0) } }
    func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { data.append(contentsOf: $0) } }
    text("RIFF"); u32(36 + bytes); text("WAVEfmt "); u32(16); u16(1); u16(1)
    u32(8000); u32(16_000); u16(2); u16(16); text("data"); u32(bytes)
    data.append(Data(count: bytes))
    return data
  }
}
