import CoreML
import Foundation
internal import Tokenizers

/// The two kinds of text multilingual-e5 was trained on, each read behind its own prefix.
public enum EmbeddingRole: String, Sendable {
	/// A short text that looks for something, such as a category's description.
	case query
	/// A text to be found, such as the first page of a document.
	case passage
}

public enum DocumentEmbeddingFailure: Error {
	case embeddingAbsent
}

/// multilingual-e5-small in Core ML, as `macintosh_application/scripts/convert_embedding_model.sh` writes it, read
/// with the model's own tokenizer. An actor, so that a prediction never runs on the main thread.
public actor DocumentEmbedder {
	/// The number of tokens the model reads; a longer text is cut, a shorter one padded.
	public static let sequenceLength = 512
	/// The compiled model in the model directory, beside `tokenizer.json` and `tokenizer_config.json`.
	public static let modelName = "DocumentEmbedding.mlmodelc"

	private static let paddingIdentifier: Int32 = 1

	private let tokenizer: any Tokenizer
	private let model: MLModel

	/// The Neural Engine by default: on an M4 Pro it predicted a full sequence in about 13 ms with a peak footprint
	/// of 190 MiB, where the GPU, which `.all` chose, took about 9 ms and 450 MiB (measured, 2026-11-29), and it
	/// leaves the GPU to the interface.
	public init(modelDirectory: URL, computeUnits: MLComputeUnits = .cpuAndNeuralEngine) async throws {
		tokenizer = try await AutoTokenizer.from(modelFolder: modelDirectory)
		let configuration = MLModelConfiguration()
		configuration.computeUnits = computeUnits
		model = try MLModel(contentsOf: modelDirectory.appending(path: Self.modelName), configuration: configuration)
	}

	/// The tokens the model reads for a text: the role's prefix, the text, and the end of sequence, which stays
	/// after a cut, as Hugging Face's tokenizer truncates.
	public func tokenIdentifiers(of text: String, role: EmbeddingRole) -> [Int] {
		let identifiers = tokenizer.encode(text: "\(role.rawValue): \(text)")
		guard identifiers.count > Self.sequenceLength else { return identifiers }
		return Array(identifiers.prefix(Self.sequenceLength - 1)) + identifiers.suffix(1)
	}

	public func embedding(of text: String, role: EmbeddingRole) throws -> TextEmbedding {
		let identifiers = tokenIdentifiers(of: text, role: role)
		let padding = Self.sequenceLength - identifiers.count
		let inputIdentifiers = MLShapedArray<Int32>(
			scalars: identifiers.map(Int32.init) + Array(repeating: Self.paddingIdentifier, count: padding),
			shape: [1, Self.sequenceLength]
		)
		let attentionMask = MLShapedArray<Int32>(
			scalars: Array(repeating: 1, count: identifiers.count) + Array(repeating: 0, count: padding),
			shape: [1, Self.sequenceLength]
		)
		let output = try model.prediction(from: MLDictionaryFeatureProvider(dictionary: [
			"input_ids": MLMultiArray(inputIdentifiers),
			"attention_mask": MLMultiArray(attentionMask),
		]))
		guard let embedding = output.featureValue(for: "embedding")?.multiArrayValue else {
			throw DocumentEmbeddingFailure.embeddingAbsent
		}
		return TextEmbedding(components: MLShapedArray<Float>(converting: embedding).scalars)
	}
}
