import Capacitor
import CoreLocation
import UIKit
import UserNotifications

// Report reminders that work with the app closed (the owner asked for this).
// The phone watches a circle around each saved rink (region monitoring, light on battery). When someone enters one,
// a notification is scheduled for 5 minutes later; leaving before then cancels it. So it only reaches people who stay.
// Location never leaves the phone. At most one reminder per rink a day.
// RinkGeofence is started by AppDelegate, so it also runs when iOS wakes the app in the background for a region event.
final class RinkGeofence: NSObject, CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
    static let shared = RinkGeofence()
    static let tapped = Notification.Name("RinkReminderTapped")

    private let manager = CLLocationManager()
    private let defaults = UserDefaults.standard
    private let stay: TimeInterval = 5 * 60
    private let radius: CLLocationDistance = 100
    private var authWaiters: [() -> Void] = []
    private var fixWaiters: [(Result<CLLocation, Error>) -> Void] = []

    func start() {
        manager.delegate = self
        UNUserNotificationCenter.current().delegate = self
    }

    // MARK: Rinks to watch

    /// rinks: [{ id, name, lat, lng }]. An empty list stops watching. iOS watches at most 20 places, so only the first 20.
    func setRinks(_ rinks: [[String: Any]]) {
        var names: [String: String] = [:]
        var wanted: [String: CLCircularRegion] = [:]
        // Without "Always", iOS can't wake the app, so nothing is watched. The app calls this again once it's allowed.
        let allowed = manager.authorizationStatus == .authorizedAlways
        for rink in allowed ? Array(rinks.prefix(20)) : [] {
            guard let id = rink["id"] as? String, let lat = rink["lat"] as? Double, let lng = rink["lng"] as? Double else { continue }
            let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lng), radius: radius, identifier: "rr-" + id)
            region.notifyOnEntry = true
            region.notifyOnExit = true
            wanted[region.identifier] = region
            names[id] = (rink["name"] as? String) ?? "the rink"
        }
        defaults.set(names, forKey: "rr.rinkNames")
        // Rinks already being watched are left alone, so opening the app at a rink doesn't lose the "they left" event.
        for region in manager.monitoredRegions where region.identifier.hasPrefix("rr-") {
            if let same = wanted[region.identifier], let old = region as? CLCircularRegion,
               abs(old.center.latitude - same.center.latitude) < 0.00001, abs(old.center.longitude - same.center.longitude) < 0.00001 {
                wanted[region.identifier] = nil
                continue
            }
            manager.stopMonitoring(for: region)
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [region.identifier])
            defaults.removeObject(forKey: "rr.at." + String(region.identifier.dropFirst(3)))
        }
        guard CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
        wanted.values.forEach { manager.startMonitoring(for: $0) }
    }

    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) {
        guard region.identifier.hasPrefix("rr-") else { return }
        let id = String(region.identifier.dropFirst(3))
        let day = Self.today()
        if defaults.string(forKey: "rr.sent." + id) == day { return }
        let names = defaults.dictionary(forKey: "rr.rinkNames") as? [String: String] ?? [:]
        let content = UNMutableNotificationContent()
        content.title = "At " + (names[id] ?? "the rink") + "?"
        content.body = "Send a quick rink report so other skaters know what the ice is like."
        content.sound = .default
        content.userInfo = ["rinkId": id]
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: stay, repeats: false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: region.identifier, content: content, trigger: trigger))
        defaults.set(Date().timeIntervalSince1970, forKey: "rr.at." + id)
    }

    func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
        guard region.identifier.hasPrefix("rr-") else { return }
        let id = String(region.identifier.dropFirst(3))
        let since = defaults.double(forKey: "rr.at." + id)
        if since > 0 && Date().timeIntervalSince1970 - since < stay {
            // Left before 5 minutes: no reminder.
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [region.identifier])
        } else if since > 0 {
            defaults.set(Self.today(), forKey: "rr.sent." + id)
        }
        defaults.removeObject(forKey: "rr.at." + id)
    }

    private static func today() -> String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    // MARK: Notifications

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        // With the app open, the app asks by itself, so the notification isn't shown on top.
        if let id = notification.request.content.userInfo["rinkId"] as? String {
            defaults.set(Self.today(), forKey: "rr.sent." + id)
        }
        completionHandler([])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        if let id = response.notification.request.content.userInfo["rinkId"] as? String {
            defaults.set(Self.today(), forKey: "rr.sent." + id)
            defaults.set(id, forKey: "rr.tapped")
            NotificationCenter.default.post(name: Self.tapped, object: nil)
        }
        completionHandler()
    }

    func takeTapped() -> String? {
        let id = defaults.string(forKey: "rr.tapped")
        defaults.removeObject(forKey: "rr.tapped")
        return id
    }

    // MARK: Where the phone is

    /// One reading, for "Near me" and to check someone is at the rink. Asks for "while using" first if nobody has asked yet.
    /// maxAge: how old, in seconds, a reading the phone already has may be. Nothing is kept or sent anywhere.
    func locate(precise: Bool, maxAge: TimeInterval, _ done: @escaping (Result<CLLocation, Error>) -> Void) {
        switch manager.authorizationStatus {
        case .notDetermined:
            authWaiters.append { [weak self] in self?.locate(precise: precise, maxAge: maxAge, done) }
            manager.requestWhenInUseAuthorization()
        case .authorizedAlways, .authorizedWhenInUse:
            if let last = manager.location, -last.timestamp.timeIntervalSinceNow <= maxAge,
               !precise || last.horizontalAccuracy <= radius {
                done(.success(last))
                return
            }
            manager.desiredAccuracy = precise ? kCLLocationAccuracyNearestTenMeters : kCLLocationAccuracyHundredMeters
            fixWaiters.append(done)
            // Asking again while a reading is on its way would cancel it, so later callers share that one.
            if fixWaiters.count == 1 { manager.requestLocation() }
        default:
            done(.failure(CLError(.denied)))
        }
    }

    private func finishFix(_ result: Result<CLLocation, Error>) {
        let waiters = fixWaiters
        fixWaiters = []
        waiters.forEach { $0(result) }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if let last = locations.last { finishFix(.success(last)) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        finishFix(.failure(error))
    }

    // MARK: Permissions

    func locationStatus() -> String {
        let on = manager.authorizationStatus == .authorizedAlways || manager.authorizationStatus == .authorizedWhenInUse
        // Watching a place needs Precise Location.
        if on && manager.accuracyAuthorization == .reducedAccuracy { return "approx" }
        switch manager.authorizationStatus {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .denied, .restricted: return "denied"
        default: return "prompt"
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let waiters = authWaiters
        authWaiters = []
        waiters.forEach { $0() }
    }

    /// Asks for "while using" first, then "Always", as Apple expects. Calls back once the person has answered
    /// (or straight away when iOS shows nothing, because they already answered before).
    func askLocation(_ done: @escaping () -> Void) {
        switch manager.authorizationStatus {
        case .notDetermined:
            authWaiters.append { [weak self] in self?.askLocation(done) }
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse:
            var finished = false
            var observer: NSObjectProtocol?
            let finish = {
                if finished { return }
                finished = true
                if let observer = observer { NotificationCenter.default.removeObserver(observer) }
                done()
            }
            authWaiters.append(finish)
            manager.requestAlwaysAuthorization()
            // iOS only shows the "Always" question once. If no question appeared, the app is still active a moment later.
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) {
                if UIApplication.shared.applicationState == .active { finish(); return }
                // "Keep Only While Using" changes nothing, so iOS may not report it: carry on when the question closes.
                if finished { return }
                observer = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { finish() }
                }
            }
        default:
            done()
        }
    }
}

@objc(RinkRemindersPlugin)
public class RinkRemindersPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RinkRemindersPlugin"
    public let jsName = "RinkReminders"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "locate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ask", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRinks", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeTapped", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        NotificationCenter.default.addObserver(forName: RinkGeofence.tapped, object: nil, queue: .main) { [weak self] _ in
            if let id = RinkGeofence.shared.takeTapped() {
                self?.notifyListeners("reminderTap", data: ["rinkId": id], retainUntilConsumed: true)
            }
        }
    }

    private func currentStatus(_ done: @escaping ([String: Any]) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let notes: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral: notes = "granted"
            case .denied: notes = "denied"
            default: notes = "prompt"
            }
            DispatchQueue.main.async {
                done(["location": RinkGeofence.shared.locationStatus(), "notifications": notes])
            }
        }
    }

    @objc func status(_ call: CAPPluginCall) {
        currentStatus { call.resolve($0) }
    }

    /// Answers in the shape app.js gets from navigator.geolocation. maxAge is in milliseconds.
    @objc func locate(_ call: CAPPluginCall) {
        let precise = call.getBool("precise") ?? false
        let maxAge = (call.getDouble("maxAge") ?? 0) / 1000
        DispatchQueue.main.async {
            RinkGeofence.shared.locate(precise: precise, maxAge: maxAge) { result in
                switch result {
                case .success(let fix):
                    var out: [String: Any] = [
                        "latitude": fix.coordinate.latitude,
                        "longitude": fix.coordinate.longitude,
                        "accuracy": fix.horizontalAccuracy,
                        "timestamp": fix.timestamp.timeIntervalSince1970 * 1000
                    ]
                    if fix.speed >= 0 { out["speed"] = fix.speed }
                    call.resolve(out)
                case .failure(let error):
                    call.reject("No location", (error as? CLError)?.code == .denied ? "DENIED" : "UNAVAILABLE")
                }
            }
        }
    }

    @objc func ask(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            RinkGeofence.shared.askLocation {
                UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
                    self.currentStatus { call.resolve($0) }
                }
            }
        }
    }

    @objc func setRinks(_ call: CAPPluginCall) {
        let rinks = call.getArray("rinks", JSObject.self) ?? []
        let list: [[String: Any]] = rinks.map { r in
            var out: [String: Any] = [:]
            if let id = r["id"] as? String { out["id"] = id }
            if let name = r["name"] as? String { out["name"] = name }
            if let lat = r["lat"] as? NSNumber { out["lat"] = lat.doubleValue }
            if let lng = r["lng"] as? NSNumber { out["lng"] = lng.doubleValue }
            return out
        }
        DispatchQueue.main.async {
            RinkGeofence.shared.setRinks(list)
            call.resolve(["watching": min(list.count, 20)])
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }

    @objc func takeTapped(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let id = RinkGeofence.shared.takeTapped() { call.resolve(["rinkId": id]) } else { call.resolve([:]) }
        }
    }
}

/// The app's web view, with Skate Scout's own native code added to it.
class RinkBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(RinkRemindersPlugin())
    }
}
