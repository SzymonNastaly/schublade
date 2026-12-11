import { useRef } from "react"
import { useDocumentUploads } from "./upload_tray"
import type { ReactNode } from "react"

export function DocumentFilePicker({ children }: { children: (open: () => void) => ReactNode }) {
	const { start } = useDocumentUploads()
	const fileInput = useRef<HTMLInputElement>(null)
	return (
		<>
			<input
				ref={fileInput}
				type="file"
				multiple
				hidden
				aria-label="Choose documents"
				accept=".pdf,application/pdf"
				onChange={(event) => {
					// Clearing the input empties its live FileList, so the files are copied first.
					const files = [...(event.target.files ?? [])]
					event.target.value = ""
					if (files.length > 0) start(files)
				}}
			/>
			{children(() => fileInput.current?.click())}
		</>
	)
}
