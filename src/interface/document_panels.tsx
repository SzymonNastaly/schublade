import { ArrowRightIcon, ArrowSquareOutIcon, FileTextIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react"
import { Link, useRouter } from "@tanstack/react-router"
import { submitDocumentDeletion } from "../utilities/server_functions"
import { MAIL_MEDIA_TYPE } from "../ingestion/source_file"
import { ActionConfirmation, documentDeletionDescription } from "./action_confirmation"
import { PanelRowButton, SectionPanel, panelRowClasses } from "./controls/section_panel"
import type { ListedDocument } from "../archive/document_listing"
import type { RetrievedDocument } from "../search/document_search"

const MAXIMUM_RELATED_DOCUMENTS = 3

interface DocumentPanelsProperties {
	document: ListedDocument
	sender: { id: string; name: string } | undefined
	senderDocuments: Array<RetrievedDocument>
	onEdit: () => void
	onDeleted: () => void
}

export function DocumentPanels({ document, sender, senderDocuments, onEdit, onDeleted }: DocumentPanelsProperties) {
	const router = useRouter()
	const archived = document.status === "archived"
	const relatedDocuments = senderDocuments.filter((other) => other.id !== document.id)
	return (
		<>
			<SectionPanel heading="Actions">
				{archived && (
					<PanelRowButton onClick={onEdit}>
						<PencilSimpleIcon size={18} aria-hidden /> Edit details
					</PanelRowButton>
				)}
				{document.mimeType !== MAIL_MEDIA_TYPE && (
					<a
						href={`/api/documents/${document.id}/original`}
						target="_blank"
						rel="noopener"
						className={panelRowClasses()}
					>
						<ArrowSquareOutIcon size={18} aria-hidden /> Open original
					</a>
				)}
				{archived && (
					<ActionConfirmation
						trigger={(open) => (
							<PanelRowButton destructive onClick={open}>
								<TrashIcon size={18} aria-hidden /> Delete document
							</PanelRowButton>
						)}
						title="Delete this document?"
						description={documentDeletionDescription(document.title)}
						confirmationLabel="Delete"
						confirmationVariant="destructive"
						action={() => submitDocumentDeletion({ data: { documentId: document.id } })}
						onCompleted={() => {
							onDeleted()
							return router.invalidate()
						}}
					/>
				)}
			</SectionPanel>
			{sender !== undefined && relatedDocuments.length > 0 && (
				<SectionPanel heading="More from this sender">
					{relatedDocuments.slice(0, MAXIMUM_RELATED_DOCUMENTS).map((related) => (
						<Link
							key={related.id}
							to="/documents/$documentId"
							params={{ documentId: related.id }}
							className={panelRowClasses()}
						>
							<FileTextIcon size={18} aria-hidden className="text-caption" />
							<span className="min-w-0 wrap-anywhere">{related.title ?? "Untitled document"}</span>
						</Link>
					))}
					<Link
						to="/"
						search={{ sender: sender.id }}
						className="flex min-h-11 items-center gap-2 px-4 font-medium text-link hover:underline"
					>
						All {senderDocuments.length} documents <ArrowRightIcon size={16} aria-hidden />
					</Link>
				</SectionPanel>
			)}
		</>
	)
}
