import AuthenticationServices
import Foundation

enum ApplicationAuthorizationFailure: Error {
	case invalidAddress
	case declined
	case invalidResponse
	case unavailable

	/// Never include a callback URL, proof, or server error body in a message.
	static func sentence(for error: Error) -> String? {
		if let sessionError = error as? ASWebAuthenticationSessionError, sessionError.code == .canceledLogin {
			return nil
		}
		switch error as? Self {
		case .declined:
			return nil
		case .invalidAddress:
			return "Enter the HTTPS address of your archive."
		case .invalidResponse:
			return "The sign-in response was invalid or expired. Try connecting again."
		case .unavailable, nil:
			return "Could not finish signing in. Check your connection or use an app token for an older archive."
		}
	}
}

/// The system browser owns the Access session. Only this object receives its callback, with
/// no global URL handler and no Schublade service between the device and the person's archive.
final class ApplicationAuthorization: NSObject, ASWebAuthenticationPresentationContextProviding {
	private let anchor: ASPresentationAnchor
	private var session: ASWebAuthenticationSession?

	init(anchor: ASPresentationAnchor) {
		self.anchor = anchor
	}

	func presentationAnchor(for _: ASWebAuthenticationSession) -> ASPresentationAnchor {
		anchor
	}

	func token(for origin: String) async throws -> String {
		let authorization = try ApplicationAuthorizationRequest(origin: origin)
		let callback = try await authenticate(at: authorization.authorizationURL)
		let request = try authorization.exchangeRequest(callback: callback)
		let configuration = URLSessionConfiguration.ephemeral
		configuration.httpCookieStorage = nil
		configuration.urlCredentialStorage = nil
		configuration.urlCache = nil
		let exchange = URLSession(configuration: configuration, delegate: RedirectRefusal(), delegateQueue: nil)
		defer { exchange.invalidateAndCancel() }
		let (bytes, response) = try await exchange.bytes(for: request)
		guard let answer = response as? HTTPURLResponse, answer.url == request.url, answer.statusCode == 200,
		      answer.mimeType == "application/json"
		else {
			throw ApplicationAuthorizationFailure.invalidResponse
		}
		var data = Data()
		for try await byte in bytes {
			guard data.count < 4096 else {
				throw ApplicationAuthorizationFailure.invalidResponse
			}
			data.append(byte)
		}
		return try ApplicationAuthorizationRequest.token(from: data)
	}

	private func authenticate(at address: URL) async throws -> URL {
		defer { session = nil }
		return try await withCheckedThrowingContinuation { continuation in
			let completion: ASWebAuthenticationSession.CompletionHandler = { callback, error in
				if let callback {
					continuation.resume(returning: callback)
				} else {
					continuation.resume(throwing: error ?? ApplicationAuthorizationFailure.unavailable)
				}
			}
			let scheme = ApplicationAuthorizationRequest.clientIdentifier
			let browser = if #available(macOS 14.4, *) {
				ASWebAuthenticationSession(url: address, callback: .customScheme(scheme), completionHandler: completion)
			} else {
				ASWebAuthenticationSession(url: address, callbackURLScheme: scheme, completionHandler: completion)
			}
			browser.presentationContextProvider = self
			session = browser
			if !browser.start() {
				continuation.resume(throwing: ApplicationAuthorizationFailure.unavailable)
			}
		}
	}
}

/// A 307 or 308 must never forward the authorization code and verifier to another URL.
private final class RedirectRefusal: NSObject, URLSessionTaskDelegate {
	nonisolated func urlSession(
		_: URLSession,
		task _: URLSessionTask,
		willPerformHTTPRedirection _: HTTPURLResponse,
		newRequest _: URLRequest,
		completionHandler: @escaping @Sendable (URLRequest?) -> Void
	) {
		completionHandler(nil)
	}
}
