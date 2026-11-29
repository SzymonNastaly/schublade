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

	/// Paused while a person paused the uploads, even with a file still finishing, then uploading
	/// while any file is counted, then examining while a folder is surveyed or a file is read.
	internal static func uploadActivity(collector: CollectorStatus?) -> UploadActivity {
		guard let collector else {
			return .idle
		}
		if case .paused = collector.submissions {
			return .paused(waitingFiles: awaitingCount(collector))
		}
		let files = uploadingCount(collector: collector)
		if files > 0 {
			return .uploading(files: files)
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

	/// The files in flight, or every file awaiting its upload once each folder collects.
	internal static func uploadingCount(collector: CollectorStatus?) -> UInt64 {
		guard let collector else {
			return 0
		}
		let submittingCount = collector.activities.reduce(into: UInt64(0)) { partial, activity in
			if case .submitting = activity {
				partial += 1
			}
		}
		return max(submittingCount, awaitingCount(collector))
	}

	/// Every file awaiting its upload, counted only once each folder collects: before that, the
	/// count holds the backlog a person has not decided on.
	internal static func awaitingCount(_ collector: CollectorStatus) -> UInt64 {
		let allCollecting = collector.folders.allSatisfy { folder in
			if case .collecting = folder.admission {
				return true
			}
			return false
		}
		return allCollecting ? collector.progress.documentsAwaitingSubmission : 0
	}
}
