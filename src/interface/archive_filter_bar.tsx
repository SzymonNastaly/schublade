import { FunnelSimpleIcon, PencilSimpleIcon } from "@phosphor-icons/react"
import { useId, useState } from "react"
import {
	activeFilterValue,
	archiveFilters,
	clearedCriteria,
	filteredTaxonomyRecord,
	offersOptionSearch,
	presentedFilters,
	rankedOptions,
} from "./active_filter_presentation"
import { useCommittedText } from "./committed_text"
import { ActionButton } from "./controls/action_button"
import { FilterPopover } from "./controls/filter_popover"
import { TextField } from "./controls/form_fields"
import { PanelRowButton } from "./controls/section_panel"
import { TaxonomyRecordDialog } from "./taxonomy_record_dialog"
import type { ArchiveFilter } from "./active_filter_presentation"
import type { ArchiveFacets } from "../archive/document_listing"
import type { SearchCriteria } from "../search/search_criteria"

type CriteriaChange = (changes: Partial<SearchCriteria>) => void

function AmountField({
	label,
	amount,
	onCommit,
}: {
	label: string
	amount: number | undefined
	onCommit: (amount: number | undefined) => void
}) {
	const [text, setText] = useCommittedText(amount === undefined ? "" : String(amount), (committed) => {
		const parsed = Number(committed)
		if (committed === "") onCommit(undefined)
		else if (Number.isFinite(parsed) && parsed >= 0) onCommit(parsed)
	})
	return (
		<TextField
			label={label}
			type="number"
			inputMode="decimal"
			min={0}
			step={0.01}
			value={text}
			onChange={(event) => setText(event.target.value)}
		/>
	)
}

interface OptionListProperties {
	filter: Extract<ArchiveFilter, { kind: "option" }>
	criteria: SearchCriteria
	facets: ArchiveFacets
	onChange: CriteriaChange
	onMaintainRecord: (recordId: string) => void
	close: () => void
}

function OptionList({ filter, criteria, facets, onChange, onMaintainRecord, close }: OptionListProperties) {
	const [searchText, setSearchText] = useState("")
	const options = filter.options(facets)
	const selected = criteria[filter.criterion]
	const record = filteredTaxonomyRecord(filter, criteria, facets)
	const listed = rankedOptions(options, searchText)
	return (
		<>
			{offersOptionSearch(options) && (
				<div className="border-b border-table-rule p-2">
					<TextField
						label={<span className="sr-only">Find {filter.noun}</span>}
						placeholder={`Find ${filter.noun}`}
						value={searchText}
						onChange={(event) => setSearchText(event.target.value)}
					/>
				</div>
			)}
			<div className="min-h-0 overflow-y-auto">
				{listed.length === 0 && <p className="px-3 py-2 text-caption">No {filter.noun} found.</p>}
				{listed.map((option) => (
					<PanelRowButton
						key={option.id}

						selected={option.id === selected}
						onClick={() => {
							onChange({ [filter.criterion]: option.id === selected ? undefined : option.id })
							close()
						}}
					>
						<span className="min-w-0 flex-1 truncate">{option.name}</span>
						<span className="text-fine font-normal text-caption">{option.documentCount}</span>
					</PanelRowButton>
				))}
			</div>
			{record !== undefined && (
				<div className="border-t border-outline">
					<PanelRowButton
						onClick={() => {
							close()
							onMaintainRecord(record.id)
						}}
					>
						<PencilSimpleIcon size={16} />
						Rename, merge, or delete…
					</PanelRowButton>
				</div>
			)}
		</>
	)
}

interface ArchiveFilterBarProperties {
	criteria: SearchCriteria
	facets: ArchiveFacets
	documentCount: number
	onChange: CriteriaChange
}

/** The archive title and filters. A phone can fold away the controls without losing the selection. */
export function ArchiveFilterBar({ criteria, facets, documentCount, onChange }: ArchiveFilterBarProperties) {
	const [maintenance, setMaintenance] = useState<{ filter: ArchiveFilter; recordId: string } | null>(null)
	const [expanded, setExpanded] = useState(false)
	const controlsId = useId()
	const filters = presentedFilters(criteria, facets)
	const activeCount = filters.filter((filter) => activeFilterValue(filter, criteria, facets) !== undefined).length
	const title = criteria.query ? "Search results" : activeCount > 0 ? "Filtered documents" : "All documents"
	// A merge moves the filter to another record and a deletion removes it, and either closes the dialog.
	const maintainedRecord = maintenance && filteredTaxonomyRecord(maintenance.filter, criteria, facets)
	return (
		<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
			<div className="flex items-center justify-between gap-2 lg:shrink-0">
				<div>
					<h1 className="font-heading text-phone-title leading-tight font-bold tracking-tight text-heading md:text-page-title">
						{title}
					</h1>
					<p className="text-fine text-caption" role="status">
						{documentCount === 1 ? "1 document" : `${documentCount} documents`}
					</p>
				</div>
				<button
					type="button"
					className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-control px-3 font-medium md:hidden ${activeCount > 0 || expanded ? "bg-chip text-link" : "border border-outline bg-surface text-field-label"}`}
					aria-expanded={expanded}
					aria-controls={controlsId}
					onClick={() => setExpanded(!expanded)}
				>
					<FunnelSimpleIcon size={18} aria-hidden />
					Filters{activeCount > 0 && ` (${activeCount})`}
				</button>
			</div>
			<div
				id={controlsId}
				className={`flex min-w-0 flex-wrap items-center gap-2 lg:justify-end ${expanded ? "" : "max-md:hidden"}`}
			>
				{filters.map((filter) => (
					<FilterPopover
						key={filter.label}
						label={filter.label}
						value={activeFilterValue(filter, criteria, facets)}
						onClear={() => onChange(clearedCriteria([filter]))}
					>
						{(close) => {
							switch (filter.kind) {
								case "option":
									return (
										<OptionList
											filter={filter}
											criteria={criteria}
											facets={facets}
											onChange={onChange}
											onMaintainRecord={(recordId) => setMaintenance({ filter, recordId })}
											close={close}
										/>
									)
								case "date_range":
									return (
										<div className="flex flex-col gap-2.5 p-3">
											<TextField
												label="From"
												type="date"
												value={criteria.earliestDocumentDate ?? ""}
												onChange={(event) => onChange({ earliestDocumentDate: event.target.value || undefined })}
											/>
											<TextField
												label="Until"
												type="date"
												value={criteria.latestDocumentDate ?? ""}
												onChange={(event) => onChange({ latestDocumentDate: event.target.value || undefined })}
											/>
										</div>
									)
								case "amount_range":
									return (
										<div className="grid grid-cols-2 gap-2.5 p-3">
											<AmountField
												label="Minimum"
												amount={criteria.minimumAmount}
												onCommit={(minimumAmount) => onChange({ minimumAmount })}
											/>
											<AmountField
												label="Maximum"
												amount={criteria.maximumAmount}
												onCommit={(maximumAmount) => onChange({ maximumAmount })}
											/>
										</div>
									)
							}
						}}
					</FilterPopover>
				))}
				{activeCount > 0 && (
					<ActionButton variant="plain" size="compact" onClick={() => onChange(clearedCriteria(archiveFilters))}>
						Clear filters
					</ActionButton>
				)}
			</div>
			{maintainedRecord && maintainedRecord.id === maintenance.recordId && (
				<TaxonomyRecordDialog record={maintainedRecord} onClose={() => setMaintenance(null)} onChange={onChange} />
			)}
		</div>
	)
}
