import CoreML
import DocumentEmbedding
import Foundation
import Testing

/// The texts, token identifiers, and embeddings that convert_embedding_model.py computed with Hugging Face's
/// tokenizer and the PyTorch model in Float32.
private struct ReferenceEmbeddings: Decodable {
	struct ReferenceText: Decodable {
		let role: String
		let text: String
		let tokenIdentifiers: [Int]
		let embedding: [Float]
	}

	let texts: [ReferenceText]

	static func read() throws -> Self {
		try JSONDecoder().decode(Self.self, from: Data(contentsOf: URL(filePath: #filePath)
				.deletingLastPathComponent()
				.appending(path: "reference_embeddings.json")))
	}
}

struct DocumentEmbedderTests {
	private static let modelDirectory = URL(filePath: #filePath)
		.deletingLastPathComponent()
		.appending(path: "../macintosh_application/build/embedding_model")
	private static let modelIsConverted = FileManager.default
		.fileExists(atPath: modelDirectory.appending(path: DocumentEmbedder.modelName).path)

	@Test(
		"The tokenizer reads each reference text as Hugging Face's does",
		.enabled(
			if: modelIsConverted,
			"Needs build/embedding_model from macintosh_application/scripts/convert_embedding_model.sh"
		)
	)
	func tokenIdentifiersEqualTheReference() async throws {
		let embedder = try await DocumentEmbedder(modelDirectory: Self.modelDirectory)

		for reference in try ReferenceEmbeddings.read().texts {
			let role = try #require(EmbeddingRole(rawValue: reference.role))
			#expect(await embedder.tokenIdentifiers(of: reference.text, role: role) == reference.tokenIdentifiers)
		}
	}

	@Test(
		"Each reference text embeds as the PyTorch reference does",
		.enabled(
			if: modelIsConverted,
			"Needs build/embedding_model from macintosh_application/scripts/convert_embedding_model.sh"
		),
		arguments: [MLComputeUnits.cpuOnly, .cpuAndGPU, .cpuAndNeuralEngine, .all]
	)
	func embeddingsMatchTheReference(computeUnits: MLComputeUnits) async throws {
		let embedder = try await DocumentEmbedder(modelDirectory: Self.modelDirectory, computeUnits: computeUnits)

		for (index, reference) in try ReferenceEmbeddings.read().texts.enumerated() {
			let role = try #require(EmbeddingRole(rawValue: reference.role))
			let embedding = try await embedder.embedding(of: reference.text, role: role)
			let similarity = embedding.cosineSimilarity(to: TextEmbedding(components: reference.embedding))
			print("Reference text \(index), compute units \(computeUnits.rawValue): cosine similarity \(similarity)")
			#expect(embedding.components.count == 384)
			#expect(similarity >= 0.99, "reference text \(index)")
		}
	}
}
