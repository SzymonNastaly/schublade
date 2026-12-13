import { Link } from "@tanstack/react-router"
import { StatusBadge } from "./controls/status_badge"
import { formatAmount, formatDocumentDate } from "./document_formatting"
import { documentStatusBadges } from "./document_status_presentation"
import { DocumentThumbnail } from "./document_thumbnail"
import type { RetrievedDocument } from "../search/document_search"

function primaryAmount(document: RetrievedDocument): string {
	const amount = document.fields.find((field) => field.fieldKey === "amount")?.value
	const currency = document.fields.find((field) => field.fieldKey === "currency")?.value
	if (typeof amount !== "number") return ""
	return formatAmount(amount, typeof currency === "string" ? currency : undefined)
}

function personLabel(document: RetrievedDocument): string {
	if (document.personName !== null) return document.personName
	return document.status === "archived" ? "Household" : ""
}

function dateLabel(document: RetrievedDocument): string {
	return document.documentDate === null ? "" : formatDocumentDate(document.documentDate)
}

function DocumentStateBadge({ document }: { document: RetrievedDocument }) {
	if (document.status === "archived") return null
	const badge = documentStatusBadges[document.status]
	return <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
}

function MatchingPassage({ document }: { document: RetrievedDocument }) {
	if (document.matchingPassage === null) return null
	return <span className="line-clamp-2 text-fine break-words text-caption">{document.matchingPassage}</span>
}

/** A stacked list or a table according to the width of the document frame. */
export function DocumentList({ documents }: { documents: Array<RetrievedDocument> }) {
	return (
		<>
			<ul className="flex flex-col divide-y divide-table-rule @xl:hidden">
				{documents.map((document) => (
					<li key={document.id}>
						<Link
							to="/documents/$documentId"
							params={{ documentId: document.id }}
							className="flex items-center gap-3 px-3.5 py-3.5 -outline-offset-2 hover:bg-row-hover"
						>
							<DocumentThumbnail documentId={document.id} className="h-13 w-10" />
							<span className="flex min-w-0 flex-1 flex-col gap-0.5">
								<span className="font-semibold wrap-anywhere text-heading">
									{document.title ?? "Untitled document"}
								</span>
								{document.senderName && (
									<span className="text-fine wrap-anywhere text-caption">{document.senderName}</span>
								)}
								<span className="flex flex-wrap justify-between gap-2 text-fine wrap-anywhere text-caption">
									<span>{[dateLabel(document), personLabel(document)].filter(Boolean).join(" · ")}</span>
									<span className="font-semibold whitespace-nowrap text-foreground">{primaryAmount(document)}</span>
								</span>
								{document.status !== "archived" && (
									<span>
										<DocumentStateBadge document={document} />
									</span>
								)}
								<MatchingPassage document={document} />
							</span>
						</Link>
					</li>
				))}
			</ul>
			<table className="hidden w-full table-fixed border-collapse @xl:table">
				<thead className="border-b border-table-rule text-left text-fine text-caption">
					<tr className="[&>th]:py-3 [&>th]:font-medium">
						<th className="w-18 pl-5">
							<span className="sr-only">Preview</span>
						</th>
						<th>Document</th>
						<th className="hidden w-[17%] @2xl:table-cell">Category</th>
						<th className="hidden w-[16%] @4xl:table-cell">Person</th>
						<th className="w-32">Date</th>
						<th className="w-32 pr-5 text-right">Amount</th>
					</tr>
				</thead>
				<tbody>
					{documents.map((document) => (
						<tr
							key={document.id}
							className="relative cursor-pointer border-b border-table-rule last:border-b-0 focus-within:bg-row-hover hover:bg-row-hover"
						>
							<td className="py-3 pl-5">
								<DocumentThumbnail documentId={document.id} className="block h-12 w-9" />
							</td>
							<td className="py-2 pr-3">
								<span className="flex min-w-0 flex-col gap-0.5">
									<Link
										to="/documents/$documentId"
										params={{ documentId: document.id }}
										className="font-semibold wrap-anywhere text-heading after:absolute after:inset-0 hover:text-link"
									>
										{document.title ?? "Untitled document"}
									</Link>
									<span className="flex flex-wrap items-center gap-2 text-fine text-caption">
										{document.senderName !== null && <span>{document.senderName}</span>}
										<span className="@4xl:hidden">{personLabel(document)}</span>
										<span className="@2xl:hidden">{document.categoryName}</span>
										<DocumentStateBadge document={document} />
									</span>
									<MatchingPassage document={document} />
								</span>
							</td>
							<td className="hidden py-2 pr-3 wrap-anywhere text-field-label @2xl:table-cell">
								{document.categoryName}
							</td>
							<td className="hidden py-2 pr-3 wrap-anywhere text-field-label @4xl:table-cell">
								{personLabel(document)}
							</td>
							<td className="py-2 pr-3 whitespace-nowrap text-field-label tabular-nums">{dateLabel(document)}</td>
							<td className="py-2 pr-5 text-right font-medium tabular-nums">{primaryAmount(document)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</>
	)
}
