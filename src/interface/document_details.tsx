import { CheckCircleIcon } from "@phosphor-icons/react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Fragment } from "react"
import { ContentTabs } from "./controls/content_tabs"
import { SectionHeading } from "./controls/page_layout"
import { StatusBadge } from "./controls/status_badge"
import { textLinkClasses } from "./controls/text_link"
import { documentDetailRows } from "./document_detail_presentation"
import { DocumentOriginal } from "./document_original"
import { DocumentRevisionForm } from "./document_revision_form"
import { documentStatusBadges } from "./document_status_presentation"
import { documentBoxFrame } from "./pdf_page_box"
import type { ArchiveFacets, ListedDocument } from "../archive/document_listing"

const labelCell = "border-b border-table-rule px-4 py-3 text-caption"
const valueCell =
	"m-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-table-rule pr-4 py-3 font-medium wrap-anywhere"

function DocumentStatusValue({ document }: { document: ListedDocument }) {
	if (document.status !== "archived") {
		const badge = documentStatusBadges[document.status]
		return <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
	}
	return (
		<>
			<CheckCircleIcon size={18} weight="fill" className="text-success" />
			Archived
		</>
	)
}

function DocumentDetailTable({ document, facets }: { document: ListedDocument; facets: ArchiveFacets }) {
	return (
		<dl className="grid grid-cols-[minmax(102px,35%)_minmax(0,1fr)] overflow-hidden rounded-list border border-outline bg-surface [&>*:nth-last-child(-n+2)]:border-b-0">
			<dt className={labelCell}>Status</dt>
			<dd className={valueCell}>
				<DocumentStatusValue document={document} />
			</dd>
			{documentDetailRows(document, facets).map(({ label, values }) => (
				<Fragment key={label}>
					<dt className={labelCell}>{label}</dt>
					<dd className={valueCell}>
						{values.map(({ text, filter }) =>
							filter === undefined ? (
								<span key={text}>{text}</span>
							) : (
								<Link key={text} to="/" search={filter} className={textLinkClasses}>
									{text}
								</Link>
							),
						)}
					</dd>
				</Fragment>
			))}
		</dl>
	)
}

function ExtractedText({ documentId }: { documentId: string }) {
	const markdown = useQuery({
		queryKey: ["documents", documentId, "content"],
		queryFn: async () => {
			const response = await fetch(`/api/documents/${documentId}/content`)
			return response.ok ? response.text() : "No text has been extracted yet."
		},
	})
	return (
		<pre
			className={`${documentBoxFrame} overflow-auto bg-surface p-5 font-body leading-relaxed wrap-anywhere whitespace-pre-wrap`}
		>
			{markdown.data ?? "Loading"}
		</pre>
	)
}

/** The original file and the extracted text, one at a time. */
export function DocumentSources({ document }: { document: ListedDocument }) {
	return (
		<div className="min-w-0 flex-[3_1_380px]">
			<ContentTabs
				tabs={[
					{
						value: "original",
						label: "Original",
						stayMounted: true,
						content: <DocumentOriginal document={document} />,
					},
					{ value: "text", label: "Extracted text", content: <ExtractedText documentId={document.id} /> },
				]}
			/>
		</div>
	)
}

interface DocumentDetailsProperties {
	document: ListedDocument
	facets: ArchiveFacets
	editing: boolean
	onEditingConcluded: () => void
}

/** The details of a document as a table, or the form that revises them. */
export function DocumentDetails({ document, facets, editing, onEditingConcluded }: DocumentDetailsProperties) {
	return (
		<section aria-label="Details" className="flex min-w-0 flex-[2_1_280px] flex-col gap-3">
			<div className="flex items-center md:min-h-10">
				<SectionHeading>Details</SectionHeading>
			</div>
			{editing ? (
				<DocumentRevisionForm document={document} facets={facets} onConcluded={onEditingConcluded} />
			) : (
				<DocumentDetailTable document={document} facets={facets} />
			)}
		</section>
	)
}
