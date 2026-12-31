import AVFoundation

/// Giữ app chạy khi người dùng sang app khác trong lúc trang tải dựng bản 1080p (hơn 30 giây iOS cho sẵn):
/// phát một đoạn im lặng, trộn chung nên không ngắt nhạc hay video của app khác. Chỉ dùng cho app cài riêng.
/// Chỉ đụng tới trên main thread.
final class Awake {
  static let shared = Awake()
  /// Quá lâu thì thôi giữ, khỏi tốn pin.
  private static let limit: TimeInterval = 15 * 60
  private var player: AVAudioPlayer?
  private var observer: NSObjectProtocol?
  private var stopTimer: Timer?

  func hold() {
    guard player == nil else { return }
    guard let player = try? AVAudioPlayer(data: Self.silence()) else { return }
    player.numberOfLoops = -1
    self.player = player
    play()
    // Cuộc gọi, báo thức làm ngắt: xong thì phát lại.
    observer = NotificationCenter.default.addObserver(
      forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
    ) { [weak self] note in
      let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap { AVAudioSession.InterruptionType(rawValue: $0) }
      if type == .ended { self?.play() }
    }
    stopTimer = Timer.scheduledTimer(withTimeInterval: Self.limit, repeats: false) { [weak self] _ in self?.release() }
  }

  /// Không tắt audio session: tivi trong app có thể đang dùng, và expo-video tự đặt lại khi phát.
  func release() {
    stopTimer?.invalidate()
    stopTimer = nil
    if let observer { NotificationCenter.default.removeObserver(observer) }
    observer = nil
    player?.stop()
    player = nil
  }

  private func play() {
    let session = AVAudioSession.sharedInstance()
    if session.category != .playback || !session.categoryOptions.contains(.mixWithOthers) {
      try? session.setCategory(.playback, options: [.mixWithOthers])
    }
    try? session.setActive(true)
    player?.play()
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
