import ApplicationBindings
import Foundation

/// Where this process keeps its state. Everything that differs between the installed application
/// and the end-to-end test is here, so no other type reads the process environment.
struct ApplicationEnvironment {
	let applicationConfiguration: ApplicationConfiguration
	let isIsolated: Bool
	/// Where the record of what Spotlight holds is kept, or nil when this process leaves Spotlight
	/// alone.
	let spotlightRecordLocation: URL?

	/// The installed environment, or in a Debug build started with
	/// `SCHUBLADE_APPLICATION_ENVIRONMENT=isolated`, the isolated one.
	static func current() -> ApplicationEnvironment {
		#if DEBUG
		if ProcessInfo.processInfo.environment["SCHUBLADE_APPLICATION_ENVIRONMENT"] == "isolated" {
			return isolated()
		}
		#endif
		return installed()
	}

	/// The state in Application Support, caches in Caches, and the token in the Keychain, all under
	/// the bundle identifier.
	private static func installed() -> ApplicationEnvironment {
		guard let bundleIdentifier = Bundle.main.bundleIdentifier else {
			preconditionFailure("The application bundle has no identifier")
		}
		let dataDirectory = URL.applicationSupportDirectory.appending(
			path: bundleIdentifier,
			directoryHint: .isDirectory
		)
		let cacheDirectory = URL.cachesDirectory.appending(
			path: bundleIdentifier,
			directoryHint: .isDirectory
		)
		return ApplicationEnvironment(
			applicationConfiguration: ApplicationConfiguration(
				dataDirectory: dataDirectory.path(percentEncoded: false),
				cacheDirectory: cacheDirectory.path(percentEncoded: false),
				originalStorageLimit: nil,
				credentialStorage: .keychain(serviceName: bundleIdentifier),
				collection: .collector
			),
			isIsolated: false,
			spotlightRecordLocation: dataDirectory.appending(path: spotlightRecordName)
		)
	}

	private static let spotlightRecordName = "spotlight_index.json"

	#if DEBUG
	/// A new temporary directory and the token in process memory, so a test never reads the
	/// Keychain or the state of an installed application. Spotlight is left alone unless
	/// `SCHUBLADE_ISOLATED_SPOTLIGHT=indexed` asks for the Debug application's items.
	private static func isolated() -> ApplicationEnvironment {
		let baseDirectory = URL.temporaryDirectory.appending(
			path: "schublade_application_\(UUID().uuidString)",
			directoryHint: .isDirectory
		)
		let dataDirectory = baseDirectory.appending(path: "data", directoryHint: .isDirectory)
		let cacheDirectory = baseDirectory.appending(path: "cache", directoryHint: .isDirectory)
		let indexesSpotlight = ProcessInfo.processInfo.environment["SCHUBLADE_ISOLATED_SPOTLIGHT"] == "indexed"
		return ApplicationEnvironment(
			applicationConfiguration: ApplicationConfiguration(
				dataDirectory: dataDirectory.path(percentEncoded: false),
				cacheDirectory: cacheDirectory.path(percentEncoded: false),
				originalStorageLimit: nil,
				credentialStorage: .processMemory,
				collection: .collector
			),
			isIsolated: true,
			spotlightRecordLocation: indexesSpotlight ? dataDirectory.appending(path: spotlightRecordName) : nil
		)
	}
	#endif
}
