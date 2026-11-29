/// A text's place in the model's space: 384 components, of length one as the model returns them.
public struct TextEmbedding: Sendable, Equatable {
	public let components: [Float]

	public init(components: [Float]) {
		self.components = components
	}

	public func cosineSimilarity(to other: TextEmbedding) -> Float {
		var product: Float = 0
		var ownSquares: Float = 0
		var otherSquares: Float = 0
		for (own, others) in zip(components, other.components) {
			product += own * others
			ownSquares += own * own
			otherSquares += others * others
		}
		return product / (ownSquares * otherSquares).squareRoot()
	}
}
