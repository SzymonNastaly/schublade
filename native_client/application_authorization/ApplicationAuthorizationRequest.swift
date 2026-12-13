import CryptoKit
import Foundation

/// One public client, one fixed callback and a fresh proof key per connection. The core supplies
/// the canonical origin. Neither the browser nor the authorization response can change it.
struct ApplicationAuthorizationRequest {
	#if os(iOS)
	static let clientIdentifier = "org.schublade.iphone"
	#else
	static let clientIdentifier = "org.schublade.application"
	#endif
	static let callbackAddress = "\(clientIdentifier):/authorization"

	let authorizationURL: URL
	private let origin: String
	private let state: String
	private let verifier: String

	init(origin: String) throws {
		guard var components = URLComponents(string: origin),
		      components.scheme == "https", let host = components.host, !host.isEmpty,
		      components.user == nil, components.password == nil, components.path.isEmpty,
		      components.query == nil, components.fragment == nil
		else {
			throw ApplicationAuthorizationFailure.invalidAddress
		}
		self.origin = origin
		state = Self.randomValue()
		verifier = Self.randomValue()
		components.path = "/connect/application"
		components.queryItems = Self.clientParameters + [
			URLQueryItem(name: "response_type", value: "code"),
			URLQueryItem(name: "state", value: state),
			URLQueryItem(name: "code_challenge", value: Self.challenge(for: verifier)),
			URLQueryItem(name: "code_challenge_method", value: "S256"),
		]
		guard let address = components.url else {
			throw ApplicationAuthorizationFailure.invalidAddress
		}
		authorizationURL = address
	}

	private static var clientParameters: [URLQueryItem] {
		[
			URLQueryItem(name: "client_id", value: clientIdentifier),
			URLQueryItem(name: "redirect_uri", value: callbackAddress),
		]
	}

	/// RFC 7636, S256. A 32-byte random value produces 43 unpadded base64url characters.
	static func challenge(for verifier: String) -> String {
		base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
	}

	private static func randomValue() -> String {
		SymmetricKey(size: .bits256).withUnsafeBytes { base64URL(Data($0)) }
	}

	private static func base64URL(_ bytes: Data) -> String {
		bytes.base64EncodedString()
			.replacingOccurrences(of: "+", with: "-")
			.replacingOccurrences(of: "/", with: "_")
			.replacingOccurrences(of: "=", with: "")
	}

	/// Check the exact callback, issuer and state before releasing the proof to the original archive.
	func exchangeRequest(callback: URL) throws -> URLRequest {
		guard var components = URLComponents(url: callback, resolvingAgainstBaseURL: false),
		      let items = components.queryItems
		else {
			throw ApplicationAuthorizationFailure.invalidResponse
		}
		components.query = nil
		guard components.string == Self.callbackAddress, Set(items.map(\.name)).count == items.count,
		      items.contains(URLQueryItem(name: "state", value: state)),
		      items.contains(URLQueryItem(name: "iss", value: origin))
		else {
			throw ApplicationAuthorizationFailure.invalidResponse
		}
		if items.contains(where: { $0.name == "error" }) {
			throw ApplicationAuthorizationFailure.declined
		}
		guard let code = items.first(where: { $0.name == "code" })?.value,
		      code.wholeMatch(of: /[A-Za-z0-9_-]{43}/) != nil,
		      let destination = URL(string: origin + "/api/v1/application_token")
		else {
			throw ApplicationAuthorizationFailure.invalidResponse
		}
		var parameters = URLComponents()
		parameters.queryItems = Self.clientParameters + [
			URLQueryItem(name: "grant_type", value: "authorization_code"),
			URLQueryItem(name: "code", value: code),
			URLQueryItem(name: "code_verifier", value: verifier),
		]
		var request = URLRequest(url: destination, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
		request.httpMethod = "POST"
		request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
		request.httpBody = parameters.percentEncodedQuery?.data(using: .utf8)
		return request
	}

	private struct TokenAnswer: Decodable {
		let tokenType: String
		let accessToken: String
	}

	static func token(from data: Data) throws -> String {
		let decoder = JSONDecoder()
		decoder.keyDecodingStrategy = .convertFromSnakeCase
		guard let answer = try? decoder.decode(TokenAnswer.self, from: data),
		      answer.tokenType == "Bearer", answer.accessToken.wholeMatch(of: /schublade_[A-Za-z0-9_-]{43}/) != nil
		else {
			throw ApplicationAuthorizationFailure.invalidResponse
		}
		return answer.accessToken
	}
}
