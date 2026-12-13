import Foundation
import XCTest
@testable import ApplicationInterface

final class ApplicationAuthorizationTests: XCTestCase {
	@MainActor
	func testOnlyTheOriginalArchiveReceivesTheProofKeyAfterAMatchingCallback() throws {
		let origin = "https://archive.example.org:8443"
		#if os(iOS)
		let client = "org.schublade.iphone"
		#else
		let client = "org.schublade.application"
		#endif
		let authorization = try ApplicationAuthorizationRequest(origin: origin)
		let address = try XCTUnwrap(URLComponents(url: authorization.authorizationURL, resolvingAgainstBaseURL: false))
		let values = try XCTUnwrap(address.queryItems)
		let state = try XCTUnwrap(values.first { $0.name == "state" }?.value)
		let challenge = try XCTUnwrap(values.first { $0.name == "code_challenge" }?.value)
		XCTAssertEqual(address.path, "/connect/application")
		XCTAssertTrue(values.contains(URLQueryItem(name: "client_id", value: client)))
		XCTAssertTrue(values.contains(URLQueryItem(name: "redirect_uri", value: "\(client):/authorization")))
		XCTAssertTrue(values.contains(URLQueryItem(name: "code_challenge_method", value: "S256")))
		XCTAssertEqual(
			ApplicationAuthorizationRequest.challenge(for: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
			"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
		)
		let code = String(repeating: "A", count: 43)
		let reply = "\(client):/authorization?state=\(state)&iss=\(origin)&code=\(code)"
		let request = try authorization.exchangeRequest(callback: XCTUnwrap(URL(string: reply)))
		XCTAssertEqual(request.url?.absoluteString, "https://archive.example.org:8443/api/v1/application_token")
		XCTAssertEqual(request.httpMethod, "POST")
		let body = try XCTUnwrap(String(data: XCTUnwrap(request.httpBody), encoding: .utf8))
		let fields = try XCTUnwrap(URLComponents(string: "?\(body)")?.queryItems)
		let proof = try XCTUnwrap(fields.first { $0.name == "code_verifier" }?.value)
		XCTAssertEqual(ApplicationAuthorizationRequest.challenge(for: proof), challenge)
		XCTAssertFalse(authorization.authorizationURL.absoluteString.contains(proof))
		XCTAssertTrue(fields.contains(URLQueryItem(name: "code", value: code)))
		XCTAssertTrue(fields.contains(URLQueryItem(name: "grant_type", value: "authorization_code")))
		let answer = Data("{\"token_type\":\"Bearer\",\"access_token\":\"schublade_\(code)\"}".utf8)
		XCTAssertEqual(try ApplicationAuthorizationRequest.token(from: answer), "schublade_\(code)")
	}

	@MainActor
	func testAnUnrelatedOrDeclinedAuthorizationCannotBeExchanged() throws {
		let origin = "https://archive.example.org"
		XCTAssertThrowsError(try ApplicationAuthorizationRequest(origin: "http://archive.example.org"))
		let authorization = try ApplicationAuthorizationRequest(origin: origin)
		let address = try XCTUnwrap(URLComponents(url: authorization.authorizationURL, resolvingAgainstBaseURL: false))
		let state = try XCTUnwrap(address.queryItems?.first { $0.name == "state" }?.value)
		let code = String(repeating: "A", count: 43)
		let prefix = ApplicationAuthorizationRequest.callbackAddress
		let reply = "\(prefix)?state=\(state)&iss=\(origin)&code=\(code)"
		for invalid in [
			reply.replacingOccurrences(of: origin, with: "https://other.example.org"),
			reply.replacingOccurrences(of: state, with: "another"),
			reply.replacingOccurrences(of: prefix, with: "\(prefix)/other"),
			reply + "&state=\(state)", reply + "#fragment", reply + "&error=access_denied",
			"\(prefix)?state=\(state)&iss=\(origin)&error=access_denied",
		] {
			let callback = try XCTUnwrap(URL(string: invalid))
			XCTAssertThrowsError(try authorization.exchangeRequest(callback: callback))
		}
	}
}
