import ApplicationBindings
import LibraryPresentation

public extension StatusLinePresentation {
	/// The sidebar's line, which says that files upload. The menu bar's menu says that on a line of
	/// its own, so it passes `includesUploads: false`.
	static func resolve(
		statuses: ApplicationStatuses,
		context: ApplicationWordingContext,
		includesUploads: Bool = true
	) -> StatusLinePresentation {
		if readsCollectorOnly(statuses) {
			return collectorOnlyPresentation
		}
		return resolve(
			library: statuses.library,
			fault: statuses.libraryFault ?? statuses.collectorFault,
			uploads: includesUploads ? uploadActivity(collector: statuses.collector) : .idle,
			context: context.library
		)
	}

	private static let collectorOnlyPresentation = StatusLinePresentation(
		symbolName: "tray.and.arrow.down",
		text: "Collector only",
		tone: .normal,
		progress: nil,
		allowsTokenReplacement: true,
		allowsSynchronize: false
	)

	/// A connected token that can only add documents, while no fault or other condition of the
	/// connection says more.
	private static func readsCollectorOnly(_ statuses: ApplicationStatuses) -> Bool {
		guard statuses.libraryFault == nil, statuses.collectorFault == nil, let library = statuses.library,
		      case let .configured(_, _, condition, permission, _, _) = library.archive,
		      permission == .collectOnly
		else {
			return false
		}
		switch condition {
		case .connected, .checking:
			return true
		case .suspended, .archiveOutdated, .unreachable, .deferred:
			return false
		}
	}

	/// A waiting document can still need a lookup or be waiting for its retry.
	internal static func uploadActivity(collector: CollectorStatus?) -> UploadActivity {
		guard let collector else {
			return .idle
		}
		let waiting = collector.progress.documentsAwaitingSubmission
		if case .paused = collector.submissions {
			return .paused(waitingFiles: waiting)
		}
		let submitting = collector.activities.count { activity in
			if case .submitting = activity {
				return true
			}
			return false
		}
		if submitting > 0 {
			return .uploading(files: UInt64(submitting))
		}
		if waiting > 0 {
			return .waiting(files: waiting)
		}
		var surveying = false
		let surveyedFiles = collector.folders.reduce(into: UInt64(0)) { partial, folder in
			if case let .surveying(filesUnderExamination) = folder.admission {
				surveying = true
				partial += filesUnderExamination
			}
		}
		let examined = max(surveyedFiles, collector.progress.filesUnderExamination)
		return surveying || examined > 0 ? .examining(files: examined) : .idle
	}
}
