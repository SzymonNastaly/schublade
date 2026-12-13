import { FilesIcon, UploadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { Link, useLoaderData, useRouterState } from "@tanstack/react-router"
import { archiveSectionOfPath } from "./archive_sections"
import { useDocumentPicker } from "./document_file_picker"

const destination =
	"flex h-[62px] min-w-0 flex-1 flex-col items-center justify-center gap-1 text-fine font-medium text-caption"

/** Keep the three frequent destinations within reach, below the upload tray and dialogs. */
export function PhoneNavigationBar() {
	const open = useDocumentPicker()
	const { failedDocumentCount } = useLoaderData({ from: "__root__" })
	const section = useRouterState({ select: (state) => archiveSectionOfPath(state.location.pathname) })
	return (
		<nav
			aria-label="Archive sections"
			className="fixed inset-x-0 bottom-0 flex border-t border-table-rule bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
		>
			<Link
				to="/"
				aria-current={section === "documents" ? "page" : undefined}
				activeOptions={{ exact: true, includeSearch: false }}
				className={`${destination} aria-[current=page]:text-link`}
			>
				<FilesIcon size={23} weight={section === "documents" ? "fill" : "regular"} aria-hidden />
				Documents
			</Link>
			<Link
				to="/failed_documents"
				aria-current={section === "failed_documents" ? "page" : undefined}
				className={`${destination} aria-[current=page]:text-warning`}
			>
				<span className="relative">
					<WarningCircleIcon size={23} weight={section === "failed_documents" ? "fill" : "regular"} aria-hidden />
					{failedDocumentCount > 0 && (
						<span className="absolute -top-1.5 left-4 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-warning-badge px-1 text-fine font-semibold text-warning">
							{failedDocumentCount}
						</span>
					)}
				</span>
				Failed<span className="sr-only"> documents</span>
			</Link>
			<button type="button" onClick={open} className={destination}>
				<UploadSimpleIcon size={23} aria-hidden />
				Upload
			</button>
		</nav>
	)
}
