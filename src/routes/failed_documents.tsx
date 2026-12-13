import { CheckCircleIcon } from "@phosphor-icons/react"
import { Link, createFileRoute } from "@tanstack/react-router"
import { EmptyState } from "../interface/controls/empty_state"
import { BreadcrumbTrail, ListFrame, PageContent, PageHeading } from "../interface/controls/page_layout"
import { textLinkClasses } from "../interface/controls/text_link"
import { DocumentThumbnail } from "../interface/document_thumbnail"
import { documentFailureSentences } from "../interface/document_status_presentation"
import { FailedDocumentActions } from "../interface/upload_tray"
import { retrieveFailedDocuments } from "../utilities/server_functions"
import type { FailedDocument } from "../archive/failed_documents"

export const Route = createFileRoute("/failed_documents")({
	loader: () => retrieveFailedDocuments(),
	component: FailedDocumentsPage,
})

function FailedDocumentRow({ document }: { document: FailedDocument }) {
	return (
		<li className="flex items-start gap-3 border-b border-table-rule px-4 py-4 last:border-b-0">
			<DocumentThumbnail documentId={document.id} className="h-[46px] w-[34px]" />
			<div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
				<Link
					to="/documents/$documentId"
					params={{ documentId: document.id }}
					className={`text-body font-semibold wrap-anywhere ${textLinkClasses}`}
				>
					{document.title ?? "Untitled document"}
				</Link>
				<p className="text-fine text-caption">{documentFailureSentences[document.failureReason]}</p>
				<FailedDocumentActions documentId={document.id} title={document.title} />
			</div>
		</li>
	)
}

function FailedDocumentsPage() {
	const failedDocuments = Route.useLoaderData()
	return (
		<PageContent>
			<BreadcrumbTrail current="Failed documents" />
			<PageHeading
				title="Failed documents"
				subtitle={
					failedDocuments.length === 0
						? null
						: `${failedDocuments.length === 1 ? "1 document" : `${failedDocuments.length} documents`} could not be archived. Retry or delete each one.`
				}
			/>
			<ListFrame>
				{failedDocuments.length === 0 ? (
					<EmptyState
						icon={<CheckCircleIcon size={40} />}
						title="No failed documents"
						description="A document that Schublade cannot archive appears here."
					/>
				) : (
					<ul className="flex flex-col">
						{failedDocuments.map((document) => (
							<FailedDocumentRow key={document.id} document={document} />
						))}
					</ul>
				)}
			</ListFrame>
		</PageContent>
	)
}
