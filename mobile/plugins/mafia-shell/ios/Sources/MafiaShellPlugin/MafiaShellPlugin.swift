import AVFoundation
import Capacitor
import Foundation

private enum RefreshKeychain {
    static let service = "com.codaze.app.mafia"
    static let account = "refresh-token"

    static func save(_ token: String) throws {
        let data = Data(token.utf8)
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(base as CFDictionary)
        var add = base
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(add as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw KeychainError.failed(status)
        }
    }

    static func read() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func clear() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}

private enum KeychainError: Error {
    case failed(OSStatus)
}

@objc(MafiaShellPlugin)
public class MafiaShellPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MafiaShellPlugin"
    public let jsName = "MafiaShell"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "storeRefreshToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readRefreshToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearRefreshToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopRecording", returnType: CAPPluginReturnPromise),
    ]

    private let maxSeconds: TimeInterval = 24
    private var recorder: AVAudioRecorder?
    private var meter: Timer?
    private var startedAt: Date?
    private var fileURL: URL?

    @objc func storeRefreshToken(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), !token.isEmpty else {
            call.reject("Missing token")
            return
        }
        do {
            try RefreshKeychain.save(token)
            call.resolve()
        } catch {
            call.reject("Could not store the session")
        }
    }

    @objc func readRefreshToken(_ call: CAPPluginCall) {
        call.resolve(["token": RefreshKeychain.read() ?? ""])
    }

    @objc func clearRefreshToken(_ call: CAPPluginCall) {
        RefreshKeychain.clear()
        call.resolve()
    }

    @objc func startRecording(_ call: CAPPluginCall) {
        AVAudioSession.sharedInstance().requestRecordPermission { granted in
            DispatchQueue.main.async {
                guard granted else {
                    call.reject("Microphone permission denied")
                    return
                }
                self.beginRecording(call)
            }
        }
    }

    @objc func stopRecording(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(self.finishRecording())
        }
    }

    private func beginRecording(_ call: CAPPluginCall) {
        stopMeter()
        recorder?.stop()
        recorder = nil

        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth])
            try session.setActive(true)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("mafia-speech-\(UUID().uuidString).m4a")
            let settings: [String: Any] = [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: 44_100,
                AVNumberOfChannelsKey: 1,
                AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue,
                AVEncoderBitRateKey: 64_000,
            ]
            let next = try AVAudioRecorder(url: url, settings: settings)
            next.isMeteringEnabled = true
            guard next.prepareToRecord(), next.record() else {
                call.reject("Could not start the microphone")
                return
            }
            fileURL = url
            recorder = next
            startedAt = Date()
            meter = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
                self?.tick()
            }
            call.resolve()
        } catch {
            call.reject("Could not start the microphone")
        }
    }

    private func tick() {
        guard let recorder else { return }
        if let startedAt, Date().timeIntervalSince(startedAt) >= maxSeconds {
            recorder.stop()
            stopMeter()
            return
        }
        recorder.updateMeters()
        let db = recorder.averagePower(forChannel: 0)
        notifyListeners("level", data: ["db": db])
    }

    private func finishRecording() -> [String: String] {
        stopMeter()
        recorder?.stop()
        recorder = nil
        startedAt = nil
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default)
        try? session.setActive(true)

        guard let fileURL else { return ["base64": "", "mime": "audio/mp4"] }
        self.fileURL = nil
        let data = (try? Data(contentsOf: fileURL)) ?? Data()
        try? FileManager.default.removeItem(at: fileURL)
        return ["base64": data.base64EncodedString(), "mime": "audio/mp4"]
    }

    private func stopMeter() {
        meter?.invalidate()
        meter = nil
    }
}
