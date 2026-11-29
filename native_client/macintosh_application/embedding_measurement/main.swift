import CoreML
import DocumentEmbedding
import Foundation

// Measures DocumentEmbedding on one kind of compute unit, in a process of its own so that its peak memory is
// the model's:
//   /usr/bin/time -l EmbeddingMeasurement <model directory> cpuOnly|cpuAndGPU|cpuAndNeuralEngine|all

let computeUnitsByName: [String: MLComputeUnits] = [
	"cpuOnly": .cpuOnly,
	"cpuAndGPU": .cpuAndGPU,
	"cpuAndNeuralEngine": .cpuAndNeuralEngine,
	"all": .all,
]
let arguments = CommandLine.arguments
guard arguments.count == 3, let computeUnits = computeUnitsByName[arguments[2]] else {
	print("Usage: EmbeddingMeasurement <model directory> \(computeUnitsByName.keys.sorted().joined(separator: "|"))")
	exit(2)
}

func milliseconds(_ duration: Duration) -> Double {
	Double(duration.components.seconds) * 1000 + Double(duration.components.attoseconds) / 1e15
}

func summary(_ durations: [Duration]) -> String {
	let sorted = durations.map(milliseconds).sorted()
	return String(
		format: "median %.2f ms, 90th percentile %.2f ms, fastest %.2f ms",
		sorted[sorted.count / 2], sorted[sorted.count * 9 / 10], sorted[0]
	)
}

/// A first page of a tenancy agreement, long enough that the model reads a full sequence.
let paragraph = """
§ 3 Miete und Nebenkosten. Die monatliche Grundmiete beträgt 845,00 €. Daneben zahlt der Mieter eine \
Vorauszahlung auf die Betriebskosten von 190,00 € sowie auf die Heiz- und Warmwasserkosten von 95,00 €. \
Über die Vorauszahlungen wird jährlich abgerechnet; Nachzahlungen und Guthaben sind innerhalb von dreißig \
Tagen nach Zugang der Abrechnung auszugleichen.
"""
let page = Array(repeating: paragraph, count: 10).joined(separator: "\n\n")
let clock = ContinuousClock()

/// Where Core ML places each operation, so that a time is known to come from the compute units it names.
let configuration = MLModelConfiguration()
configuration.computeUnits = computeUnits
let plan = try await MLComputePlan.load(
	contentsOf: URL(filePath: arguments[1]).appending(path: DocumentEmbedder.modelName),
	configuration: configuration
)
guard case let .program(program) = plan.modelStructure, let function = program.functions["main"] else {
	print("The model is no ML Program with a main function")
	exit(1)
}

var operationsByDevice: [String: Int] = [:]
for operation in function.block.operations where operation.operatorName != "const" {
	let device = switch plan.deviceUsage(for: operation)?.preferred {
	case .cpu: "CPU"
	case .gpu: "GPU"
	case .neuralEngine: "Neural Engine"
	case nil: "none"
	@unknown default: "unknown"
	}
	operationsByDevice[device, default: 0] += 1
}

print("Operations by preferred device: \(operationsByDevice.sorted { $0.key < $1.key })")

let loadStart = clock.now
let embedder = try await DocumentEmbedder(modelDirectory: URL(filePath: arguments[1]), computeUnits: computeUnits)
print("Compute units \(arguments[2]); load \(String(format: "%.0f", milliseconds(clock.now - loadStart))) ms")
let tokenCount = await embedder.tokenIdentifiers(of: page, role: .passage).count
print("Page of \(page.count) characters, \(tokenCount) tokens read")

for _ in 0 ..< 5 {
	_ = try await embedder.embedding(of: page, role: .passage)
}

var tokenizationDurations: [Duration] = []
var embeddingDurations: [Duration] = []
var componentCount = 0
for _ in 0 ..< 50 {
	let tokenizationStart = clock.now
	componentCount += await embedder.tokenIdentifiers(of: page, role: .passage).count
	tokenizationDurations.append(clock.now - tokenizationStart)
	let embeddingStart = clock.now
	componentCount += try await embedder.embedding(of: page, role: .passage).components.count
	embeddingDurations.append(clock.now - embeddingStart)
}

print("Tokenization over 50 runs: \(summary(tokenizationDurations))")
print("Embedding, tokenization included, over 50 runs: \(summary(embeddingDurations))")
print("Tokens and components read: \(componentCount)")
