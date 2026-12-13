import ApplicationBindings

/// Everything a screen asks of the application root. Each command throws the one refusal it can
/// answer.
public protocol ApplicationCommands {
	func authorizationOrigin(address: String) async throws(ConnectionRefusal) -> String
	func connectArchive(address: String, token: String) async throws(ConnectionRefusal) -> ConnectionGrant
}
