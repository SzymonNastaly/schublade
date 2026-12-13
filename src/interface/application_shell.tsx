import { FilesIcon, GearIcon, MagnifyingGlassIcon, UploadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react"
import { Link, useLoaderData, useNavigate, useRouterState, useSearch } from "@tanstack/react-router"
import { useEffect, useRef } from "react"
import { ApplicationLogo } from "./application_logo"
import { archiveSectionOfPath } from "./archive_sections"
import { useCommittedText } from "./committed_text"
import { ActionButton } from "./controls/action_button"
import { ProgressSpinner } from "./controls/progress_spinner"
import { useDocumentPicker } from "./document_file_picker"
import type { ArchiveSection } from "./archive_sections"
import type { ReactNode } from "react"

/**
 * The one search field of the application. On the archive it searches as the member types, as
 * the archive's other filters apply at once. Anywhere else it waits for Enter, so that typing a
 * word does not take the member away from the page.
 */
function ArchiveSearchField({ onArchive }: { onArchive: boolean }) {
	const input = useRef<HTMLInputElement>(null)
	const navigate = useNavigate()
	const committedQuery = useSearch({ strict: false, select: (search) => search.query ?? "" })
	const searching = useRouterState({ select: (state) => state.location.href !== state.resolvedLocation?.href })
	const searchArchive = (query: string) =>
		void navigate({
			to: "/",
			search: (previous) => {
				const { query: _replaced, ...others } = onArchive ? previous : { query: undefined }
				return query === "" ? others : { ...others, query }
			},
			replace: onArchive,
		})
	const [text, setText] = useCommittedText(committedQuery, (committed) => {
		if (onArchive) searchArchive(committed)
	})
	useEffect(() => {
		const focusSearch = (event: KeyboardEvent) => {
			const target = event.target instanceof HTMLElement ? event.target : null
			const editing =
				target !== null && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
			const shortcut = (event.key === "k" && (event.metaKey || event.ctrlKey)) || (event.key === "/" && !editing)
			if (!shortcut) return
			event.preventDefault()
			input.current?.focus()
			input.current?.select()
		}
		window.addEventListener("keydown", focusSearch)
		return () => window.removeEventListener("keydown", focusSearch)
	}, [])
	return (
		<form
			role="search"
			className={`flex h-11 min-w-0 items-center rounded-list border border-transparent bg-inset focus-within:border-primary focus-within:bg-surface md:h-10 md:max-w-xl md:flex-1 ${onArchive ? "max-md:order-last max-md:w-full" : "max-md:hidden"}`}
			onSubmit={(event) => {
				event.preventDefault()
				searchArchive(text.trim())
			}}
		>
			<button
				type="submit"
				aria-label="Search"
				className="flex h-full w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-caption hover:text-link"
			>
				{searching ? <ProgressSpinner /> : <MagnifyingGlassIcon size={20} aria-hidden />}
			</button>
			<input
				ref={input}
				type="search"
				aria-label="Search documents"
				placeholder="Search documents"
				value={text}
				onChange={(event) => setText(event.target.value)}
				className="h-full min-w-0 flex-1 bg-transparent pr-3 text-foreground outline-none placeholder:text-caption"
			/>
			{!text && (
				<kbd
					aria-hidden
					className="mr-2 hidden size-6 items-center justify-center rounded-field border border-outline bg-surface font-body text-fine text-caption lg:flex"
				>
					/
				</kbd>
			)}
		</form>
	)
}

function ArchiveNavigation({ section }: { section: ArchiveSection }) {
	const { failedDocumentCount, releaseStanding } = useLoaderData({ from: "__root__" })
	const open = useDocumentPicker()
	const linkClasses =
		"inline-flex h-11 items-center justify-center gap-1.5 rounded-control px-2.5 font-medium text-field-label hover:bg-inset md:h-10"
	return (
		<nav aria-label="Archive" className="flex shrink-0 items-center gap-1 lg:gap-2">
			<Link
				to="/"
				activeOptions={{ exact: true, includeSearch: false }}
				aria-current={section === "documents" ? "page" : undefined}
				className={`${linkClasses} aria-[current=page]:bg-chip aria-[current=page]:text-link max-md:hidden`}
			>
				<FilesIcon size={21} aria-hidden />
				<span className="max-lg:sr-only">Documents</span>
			</Link>
			{(failedDocumentCount > 0 || section === "failed_documents") && (
				<Link
					to="/failed_documents"
					aria-current={section === "failed_documents" ? "page" : undefined}
					className={`${linkClasses} aria-[current=page]:bg-warning-badge aria-[current=page]:text-warning max-md:hidden`}
				>
					<WarningCircleIcon size={21} aria-hidden />
					<span className="max-lg:sr-only">Failed documents</span>
					{failedDocumentCount > 0 && (
						<span className="rounded-full bg-warning-badge px-2 text-fine font-semibold text-warning">
							{failedDocumentCount}
						</span>
					)}
				</Link>
			)}
			<Link
				to="/settings"
				aria-current={section === "settings" ? "page" : undefined}
				className={`${linkClasses} relative aria-[current=page]:bg-success-badge aria-[current=page]:text-success`}
			>
				<GearIcon size={23} aria-hidden />
				<span className="max-lg:sr-only">Settings</span>
				{releaseStanding.available !== undefined && (
					<>
						<span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-success" />
						<span className="sr-only">, a new archive release is available</span>
					</>
				)}
			</Link>
			<div className="ml-1 max-md:hidden">
				<ActionButton variant="primary" icon={UploadSimpleIcon} onClick={open}>
					Upload<span className="sr-only"> documents</span>
				</ActionButton>
			</div>
		</nav>
	)
}

export function ApplicationShell({ children }: { children: ReactNode }) {
	const pathname = useRouterState({ select: (state) => state.location.pathname })
	return (
		<>
			<header className="border-b border-table-rule bg-surface">
				<div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:flex-nowrap md:px-6 md:py-3.5 lg:gap-x-8 lg:px-8">
					<ApplicationLogo />
					<ArchiveSearchField onArchive={pathname === "/"} />
					<ArchiveNavigation section={archiveSectionOfPath(pathname)} />
				</div>
			</header>
			<div className="mx-auto w-full max-w-[1240px]">{children}</div>
		</>
	)
}
