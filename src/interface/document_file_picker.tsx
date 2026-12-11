import { FilePdfIcon, FilesIcon, UploadSimpleIcon } from "@phosphor-icons/react"
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { ActionButton } from "./controls/action_button"
import { FailureMessage } from "./controls/form_fields"
import { ModalDialog } from "./controls/modal_dialog"
import { exceedsSelectionLimit, reviewDocumentSelection } from "./document_selection"
import { useDocumentUploads } from "./upload_tray"
import type { ReactNode } from "react"

const OpenDocumentPicker = createContext<(() => void) | null>(null)

export function useDocumentPicker() {
	const open = useContext(OpenDocumentPicker)
	if (open === null) throw new Error("useDocumentPicker needs a DocumentFilePicker above it")
	return open
}

interface Candidate {
	file: File
	selected: boolean
}

/** One drop destination for the entire archive and both upload buttons. Nothing is sent until confirmation. */
export function DocumentFilePicker({ children }: { children: ReactNode }) {
	const { start } = useDocumentUploads()
	const fileInput = useRef<HTMLInputElement>(null)
	const selectionNumber = useRef(0)
	const [open, setOpen] = useState(false)
	const [reading, setReading] = useState(false)
	const [candidates, setCandidates] = useState<Array<Candidate>>([])
	const [warnings, setWarnings] = useState<Array<string>>([])
	const selected = candidates.filter((candidate) => candidate.selected).map(({ file }) => file)
	const tooMany = exceedsSelectionLimit(selected)

	function close() {
		selectionNumber.current++
		setOpen(false)
		setReading(false)
		setCandidates([])
		setWarnings([])
	}

	const review = useCallback(async (files: Array<File>) => {
		if (files.length === 0) return
		const number = ++selectionNumber.current
		setOpen(true)
		setReading(true)
		setWarnings([])
		const result = await reviewDocumentSelection(files)
		if (number !== selectionNumber.current) return
		setCandidates(result.documents.map((file) => ({ file, selected: true })))
		setWarnings(result.warnings)
		setReading(false)
	}, [])

	useEffect(() => {
		function allowFiles(event: DragEvent) {
			if (event.dataTransfer?.types.includes("Files")) event.preventDefault()
		}
		function drop(event: DragEvent) {
			if (!event.dataTransfer?.types.includes("Files")) return
			event.preventDefault()
			void review([...event.dataTransfer.files])
		}
		window.addEventListener("dragover", allowFiles)
		window.addEventListener("drop", drop)
		return () => {
			window.removeEventListener("dragover", allowFiles)
			window.removeEventListener("drop", drop)
		}
	}, [review])

	return (
		<OpenDocumentPicker.Provider value={() => setOpen(true)}>
			{children}
			<ModalDialog
				open={open}
				onOpenChange={close}
				section="documents"
				title="Upload documents"
				description="Choose PDFs or saved email messages (.eml). Your browser extracts the attachments. Only selected PDFs are uploaded."
			>
				<input
					ref={fileInput}
					type="file"
					multiple
					hidden
					aria-label="Choose documents"
					accept=".pdf,application/pdf,.eml,message/rfc822"
					onChange={(event) => {
						void review([...(event.target.files ?? [])])
						event.target.value = ""
					}}
				/>
				{candidates.length === 0 || reading ? (
					<div className="flex flex-col items-center gap-3 rounded-list border border-dashed border-control-border bg-chip px-3 py-5">
						<FilesIcon className="text-primary" size={36} weight="duotone" />
						<span className="font-bold text-heading">Drop PDFs or email files here</span>
						<ActionButton variant="secondary" pending={reading} onClick={() => fileInput.current?.click()}>
							{reading ? "Looking for PDFs…" : "Choose files"}
						</ActionButton>
					</div>
				) : (
					<div className="max-h-60 divide-y divide-table-rule overflow-y-auto rounded-list border border-table-border">
						{candidates.map(({ file, selected: checked }, index) => (
							<label
								key={index}
								className="flex min-h-12 cursor-pointer items-center gap-2 px-3 py-2 hover:bg-row-hover"
							>
								<input
									type="checkbox"
									className="size-4 shrink-0 accent-primary"
									checked={checked}
									onChange={() => {
										setCandidates((previous) =>
											previous.map((entry, position) =>
												position === index ? { ...entry, selected: !entry.selected } : entry,
											),
										)
									}}
								/>
								<FilePdfIcon className="shrink-0 text-primary" size={23} />
								<span className="min-w-0 flex-1 truncate font-bold" title={file.name}>
									{file.name}
								</span>
								<span className="text-fine text-caption">{Math.ceil(file.size / 1000)} KB</span>
							</label>
						))}
					</div>
				)}
				{warnings.length > 0 && <FailureMessage>{warnings.join(" ")}</FailureMessage>}
				{tooMany ? (
					<FailureMessage>Select up to 20 PDFs and 50 MB in total.</FailureMessage>
				) : (
					<p className="text-fine text-caption">Up to 20 files, 25 MB each and 50 MB in total.</p>
				)}
				<div className="flex flex-wrap items-center justify-end gap-2">
					{candidates.length > 0 && !reading && (
						<div className="mr-auto max-sm:w-full">
							<ActionButton variant="plain" size="compact" onClick={() => fileInput.current?.click()}>
								Replace files
							</ActionButton>
						</div>
					)}
					<ActionButton variant="secondary" onClick={close}>
						Cancel
					</ActionButton>
					<ActionButton
						variant="primary"
						icon={UploadSimpleIcon}
						disabled={reading || selected.length === 0 || tooMany}
						onClick={() => {
							start(selected)
							close()
						}}
					>
						{selected.length === 0 ? "Upload" : `Upload ${selected.length} PDF${selected.length === 1 ? "" : "s"}`}
					</ActionButton>
				</div>
			</ModalDialog>
		</OpenDocumentPicker.Provider>
	)
}
