import {
	ArrowClockwiseIcon,
	CaretDownIcon,
	ClockCounterClockwiseIcon,
	DownloadSimpleIcon,
	KeyIcon,
	LockOpenIcon,
	PlugsConnectedIcon,
	PlugsIcon,
	ProhibitIcon,
	TrashIcon,
} from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { createFileRoute, useLoaderData, useRouter } from "@tanstack/react-router"
import { useState } from "react"
import { ActionConfirmation } from "../interface/action_confirmation"
import { ActionButton } from "../interface/controls/action_button"
import { CopyableText } from "../interface/controls/copyable_text"
import { EmptyState } from "../interface/controls/empty_state"
import { FailureMessage, SelectionField, TextField } from "../interface/controls/form_fields"
import { NoticeBox } from "../interface/controls/notice_box"
import {
	BreadcrumbTrail,
	ListFrame,
	PageColumns,
	PageContent,
	PageHeading,
	SectionHeading,
} from "../interface/controls/page_layout"
import { panelRowClasses } from "../interface/controls/section_panel"
import { SwitchField } from "../interface/controls/switch_field"
import { textLinkClasses } from "../interface/controls/text_link"
import { formatTimestamp } from "../interface/document_formatting"
import {
	closeClientRegistrationWindowRecord,
	issueApiTokenRecord,
	listApiTokenRecords,
	listAuditEventRecords,
	listAuthorizedClientRecords,
	listTrashedDocumentRecords,
	openClientRegistrationWindowRecord,
	permanentlyDeleteTrashedDocumentRecord,
	restoreTrashedDocumentRecord,
	retrieveClientRegistrationWindow,
	revokeApiTokenRecord,
	revokeAuthorizedClientRecord,
	submitReleaseMonitoring,
} from "../utilities/server_functions"
import { MODEL_CONTEXT_PROTOCOL_PATH } from "../model_context_protocol/authorization_server_paths"
import type { AuditEventRecord } from "../archive/audit_events"
import type { TrashedDocument } from "../archive/document_revision"
import type { ApiTokenListing } from "../authentication/api_tokens"
import type { AuthorizedClientListing } from "../model_context_protocol/authorization_grants"
import type { ClientRegistrationWindowState } from "../model_context_protocol/client_registration_window"
import type { ReleaseStanding } from "../release_monitoring/release_monitoring"
import type { ReactNode } from "react"

export const Route = createFileRoute("/settings")({
	loader: async () => {
		const [tokens, authorizedClients, registrationWindow, trashedDocuments, auditEvents] = await Promise.all([
			listApiTokenRecords(),
			listAuthorizedClientRecords(),
			retrieveClientRegistrationWindow(),
			listTrashedDocumentRecords(),
			listAuditEventRecords(),
		])
		return { tokens, authorizedClients, registrationWindow, trashedDocuments, auditEvents }
	},
	component: SettingsPage,
})

const levelLabels: Record<ApiTokenListing["level"], string> = {
	ingest: "Adds documents",
	read: "Reads and adds documents",
	modify: "Modify",
	administer: "Reads, adds, and deletes documents",
}

const headerCell = "py-3 pr-3 text-left font-medium first:pl-3.5"
const bodyCell = "py-3 pr-3 first:pl-3.5 @max-2xl:py-0.5 @max-2xl:pl-3.5 @max-2xl:text-fine @max-2xl:text-caption"
const primaryBodyCell =
	"py-3 pr-3 font-semibold wrap-anywhere first:pl-3.5 @max-2xl:py-0.5 @max-2xl:pl-3.5 @max-2xl:text-body @max-2xl:text-foreground"
const bodyRow = "border-b border-table-rule last:border-b-0 @max-2xl:flex @max-2xl:flex-col @max-2xl:py-2.5"
const actionCell = "py-3 pr-3.5 @2xl:text-right @max-2xl:pt-2 @max-2xl:pl-3.5"

function formatTime(time: Date | null): string {
	return time === null ? "Never" : formatTimestamp(time)
}

/** A table from the md breakpoint upward, and a stack of rows below it. */
function RecordTable({ headings, children }: { headings: Array<string>; children: ReactNode }) {
	return (
		<ListFrame>
			<table className="w-full border-collapse @max-2xl:block">
				<thead className="@max-2xl:hidden">
					<tr className="border-b border-table-rule text-fine text-caption">
						{headings.map((heading) => (
							<th key={heading} className={headerCell}>
								{heading}
							</th>
						))}
						<th />
					</tr>
				</thead>
				<tbody className="@max-2xl:block">{children}</tbody>
			</table>
		</ListFrame>
	)
}

function PhoneCaption({ children }: { children: string }) {
	return <span className="@2xl:hidden">{children} </span>
}

const tokenPermissionOptions = [
	{ value: "read", label: "Reads and adds documents" },
	{ value: "administer", label: "Reads, adds, and deletes documents" },
] as const

const tokenExpirationOptions = [
	{ value: "never", label: "Never" },
	{ value: "30", label: "30 days" },
	{ value: "90", label: "90 days" },
	{ value: "365", label: "1 year" },
] as const

function TokenIssuance() {
	const router = useRouter()
	const [description, setDescription] = useState("")
	const [level, setLevel] = useState<"read" | "administer">("read")
	const [expiration, setExpiration] = useState<"never" | "30" | "90" | "365">("never")
	const issuance = useMutation({
		mutationFn: (issued: { description: string; level: "read" | "administer"; expiresInDays: number | null }) =>
			issueApiTokenRecord({ data: issued }),
		onSuccess: () => {
			setDescription("")
			void router.invalidate()
		},
	})
	return (
		<form
			className="flex flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault()
				if (description.trim() !== "") {
					issuance.mutate({
						description: description.trim(),
						level,
						expiresInDays: expiration === "never" ? null : Number(expiration),
					})
				}
			}}
		>
			<div className="grid grid-cols-1 gap-3 rounded-list border border-outline bg-surface p-4 md:grid-cols-2 md:items-end xl:grid-cols-[1fr_auto_auto_auto]">
				<TextField
					label="Description"
					placeholder="Schublade on Jonas's Mac"
					value={description}
					onChange={(event) => setDescription(event.target.value)}
				/>
				<SelectionField
					label="Permission"
					value={level}
					options={tokenPermissionOptions}
					onChange={(event) => setLevel(event.target.value as "read" | "administer")}
				/>
				<SelectionField
					label="Expires"
					value={expiration}
					options={tokenExpirationOptions}
					onChange={(event) => setExpiration(event.target.value as "never" | "30" | "90" | "365")}
				/>
				<ActionButton type="submit" variant="primary" icon={KeyIcon} stretchOnPhone pending={issuance.isPending}>
					Issue app token
				</ActionButton>
			</div>
			{issuance.isError && <FailureMessage>{issuance.error.message}</FailureMessage>}
			{issuance.data && (
				<NoticeBox title="Copy this token now">
					<span className="text-field-label">
						Schublade stores only a digest of the token and cannot show it again.
					</span>
					<CopyableText text={issuance.data.token} />
				</NoticeBox>
			)}
		</form>
	)
}

function TokenTable({ tokens }: { tokens: Array<ApiTokenListing> }) {
	const router = useRouter()
	const revocation = useMutation({
		mutationFn: (tokenId: string) => revokeApiTokenRecord({ data: { tokenId } }),
		onSettled: () => router.invalidate(),
	})
	if (tokens.length === 0) {
		return (
			<ListFrame>
				<EmptyState
					icon={<KeyIcon size={32} />}
					title="No tokens"
					description="Each device you connect will appear here."
				/>
			</ListFrame>
		)
	}
	return (
		<RecordTable headings={["Description", "Permission", "Issued", "Expires", "Last used"]}>
			{tokens.map((token) => (
				<tr key={token.id} className={bodyRow}>
					<td className={primaryBodyCell}>{token.description}</td>
					<td className={`${bodyCell} wrap-anywhere`}>{levelLabels[token.level]}</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Issued</PhoneCaption>
						{formatTime(token.createdAt)}
					</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Expires</PhoneCaption>
						{formatTime(token.expiresAt)}
					</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Last used:</PhoneCaption>
						{formatTime(token.lastUsedAt)}
					</td>
					<td className={actionCell}>
						<ActionButton
							variant="secondaryDestructive"
							size="compact"
							icon={ProhibitIcon}
							pending={revocation.isPending && revocation.variables === token.id}
							onClick={() => revocation.mutate(token.id)}
						>
							Revoke
						</ActionButton>
					</td>
				</tr>
			))}
		</RecordTable>
	)
}

function AuthorizedClientTable({ clients }: { clients: Array<AuthorizedClientListing> }) {
	const router = useRouter()
	const revocation = useMutation({
		mutationFn: (grantId: string) => revokeAuthorizedClientRecord({ data: { grantId } }),
		onSettled: () => router.invalidate(),
	})
	if (clients.length === 0) {
		return (
			<ListFrame>
				<EmptyState
					icon={<PlugsConnectedIcon size={32} />}
					title="No connected clients"
					description="Select Connect a new client above to pair Claude or another assistant, and Schublade asks what it may read."
				/>
			</ListFrame>
		)
	}
	return (
		<RecordTable headings={["Client", "May read", "Connected", "Expires"]}>
			{clients.map((client) => (
				<tr key={client.grantId} className={bodyRow}>
					<td className={primaryBodyCell}>{client.clientName}</td>
					<td className={`${bodyCell} wrap-anywhere`}>
						<PhoneCaption>May read:</PhoneCaption>
						{client.accessSummary}
					</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Connected</PhoneCaption>
						{formatTime(client.authorizedAt)}
					</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Expires</PhoneCaption>
						{formatTime(client.expiresAt)}
					</td>
					<td className={actionCell}>
						<ActionButton
							variant="secondaryDestructive"
							size="compact"
							icon={PlugsIcon}
							pending={revocation.isPending && revocation.variables === client.grantId}
							onClick={() => revocation.mutate(client.grantId)}
						>
							Disconnect
						</ActionButton>
					</td>
				</tr>
			))}
		</RecordTable>
	)
}

/** What the archive knows of its own release and of the newest one, in a sentence or two. */
function ReleaseStandingDescription({ standing }: { standing: ReleaseStanding }) {
	const { running, available } = standing
	if (available !== undefined && running?.release !== undefined) {
		return (
			<NoticeBox title={`Archive ${available.number} is available. This archive runs archive ${running.release}.`}>
				<a href={available.changesUrl} target="_blank" rel="noreferrer" className={`${textLinkClasses} w-fit`}>
					What's new
				</a>
				<span className="text-field-label">To update, run this command in the installation's folder:</span>
				<CopyableText text="pnpm release:install" />
			</NoticeBox>
		)
	}
	return (
		<p className="max-w-[760px] text-field-label">
			{[runningSentence(running), checkSentence(standing)].filter((sentence) => sentence !== undefined).join(" ")}
		</p>
	)
}

function runningSentence(running: ReleaseStanding["running"]): string {
	if (running === undefined)
		return "This archive was not deployed with pnpm run deploy, so it does not know its release."
	if (running.release === undefined) {
		return `This archive runs commit ${running.commit.slice(0, 7)}, which is no release, so it offers no update.`
	}
	return `This archive runs archive ${running.release}.`
}

function checkSentence({ running, monitoring }: ReleaseStanding): string | undefined {
	if (monitoring.kind === "disabled") return undefined
	if (monitoring.checkedAt === undefined)
		return "It has not checked for a new release yet and checks within 15 minutes."
	const checked = formatTimestamp(monitoring.checkedAt)
	if (monitoring.newest === undefined) return `The last check, ${checked}, received no list of releases.`
	if (running?.release === undefined)
		return `The newest release is archive ${monitoring.newest.number}, as of ${checked}.`
	return `No newer release exists, as of ${checked}.`
}

function ReleaseMonitoringSettings() {
	const router = useRouter()
	const { releaseStanding } = useLoaderData({ from: "__root__" })
	const switching = useMutation({
		mutationFn: (enabled: boolean) => submitReleaseMonitoring({ data: { enabled } }),
		onSettled: () => router.invalidate(),
	})
	const enabled = switching.isPending ? switching.variables : releaseStanding.monitoring.kind === "enabled"
	return (
		<>
			<SwitchField
				label="Check for new archive releases once a day"
				checked={enabled}
				pending={switching.isPending}
				onCheckedChange={(checked) => switching.mutate(checked)}
			/>
			<p className="max-w-[760px] text-field-label">
				The check is off until someone turns it on here or during pnpm run provision. Once on, it asks schublade.org for
				the list of releases and sends nothing about the archive or its documents, but schublade.org then sees the
				domain the archive runs under, which Cloudflare adds to every request a Worker sends.
			</p>
			{switching.isError && <FailureMessage>{switching.error.message}</FailureMessage>}
			<ReleaseStandingDescription standing={releaseStanding} />
		</>
	)
}

function TrashedDocumentTable({ documents }: { documents: Array<TrashedDocument> }) {
	const router = useRouter()
	const restoration = useMutation({
		mutationFn: (documentId: string) => restoreTrashedDocumentRecord({ data: { documentId } }),
		onSettled: () => router.invalidate(),
	})
	if (documents.length === 0) {
		return (
			<ListFrame>
				<EmptyState
					icon={<TrashIcon size={32} />}
					title="Trash is empty"
					description="Deleted documents wait here for 30 days before Schublade removes their stored files permanently."
				/>
			</ListFrame>
		)
	}
	return (
		<RecordTable headings={["Document", "Deleted", "Permanent deletion"]}>
			{documents.map((document) => (
				<tr key={document.id} className={bodyRow}>
					<td className={primaryBodyCell}>{document.title ?? "Untitled document"}</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Deleted</PhoneCaption>
						{formatTime(document.deletedAt)}
					</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Permanent deletion</PhoneCaption>
						{formatTime(document.purgeAt)}
					</td>
					<td className={actionCell}>
						<div className="flex flex-wrap gap-2 @2xl:justify-end">
							<ActionButton
								variant="secondary"
								size="compact"
								icon={ArrowClockwiseIcon}
								pending={restoration.isPending && restoration.variables === document.id}
								onClick={() => restoration.mutate(document.id)}
							>
								Restore
							</ActionButton>
							<ActionConfirmation
								title="Delete permanently?"
								description={`Schublade permanently deletes the original file, extracted text, and all records of “${document.title ?? "Untitled document"}”. You cannot undo this.`}
								confirmationLabel="Delete permanently"
								confirmationVariant="destructive"
								action={() => permanentlyDeleteTrashedDocumentRecord({ data: { documentId: document.id } })}
								onCompleted={() => router.invalidate()}
								trigger={(open) => (
									<ActionButton variant="secondaryDestructive" size="compact" icon={TrashIcon} onClick={open}>
										Delete permanently
									</ActionButton>
								)}
							/>
						</div>
					</td>
				</tr>
			))}
		</RecordTable>
	)
}

const auditActionLabels: Record<string, string> = {
	api_token_issued: "API token issued",
	api_token_revoked: "API token revoked",
	authorization_grant_approved: "MCP client connected",
	authorization_grant_revoked: "MCP client disconnected",
	client_registration_window_opened: "MCP registration window opened",
	client_registration_window_closed: "MCP registration window closed",
	document_trashed: "Document moved to Trash",
	document_restored: "Document restored from Trash",
	document_permanently_deleted: "Document permanently deleted",
	taxonomy_merged: "Taxonomy records merged",
	taxonomy_deleted: "Taxonomy record deleted",
	release_monitoring_updated: "Release check setting updated",
}

function ClientRegistrationControl({
	windowState,
	endpointUrl,
}: {
	windowState: ClientRegistrationWindowState
	endpointUrl: string
}) {
	const router = useRouter()
	const opening = useMutation({
		mutationFn: () => openClientRegistrationWindowRecord(),
		onSettled: () => router.invalidate(),
	})
	const closing = useMutation({
		mutationFn: () => closeClientRegistrationWindowRecord(),
		onSettled: () => router.invalidate(),
	})
	if (windowState.open && windowState.openUntil !== null) {
		return (
			<NoticeBox title={`Registration is open until ${formatTimestamp(windowState.openUntil)}`}>
				<span className="text-field-label">
					Add this address to Claude or another MCP client. Schublade will ask what it may read, and registration closes
					automatically after 15 minutes.
				</span>
				<CopyableText text={endpointUrl} />
				<div>
					<ActionButton variant="secondary" size="compact" pending={closing.isPending} onClick={() => closing.mutate()}>
						Close registration now
					</ActionButton>
				</div>
				{closing.isError && <FailureMessage>{closing.error.message}</FailureMessage>}
			</NoticeBox>
		)
	}
	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center justify-between gap-3 rounded-list border border-outline bg-surface p-4">
				<span className="min-w-0 flex-[1_1_300px] text-field-label">
					New client registration is closed by default. Open a 15-minute window to get the server address and connect an
					assistant.
				</span>
				<ActionButton
					variant="primary"
					size="compact"
					icon={LockOpenIcon}
					pending={opening.isPending}
					onClick={() => opening.mutate()}
				>
					Connect a new client
				</ActionButton>
			</div>
			{opening.isError && <FailureMessage>{opening.error.message}</FailureMessage>}
		</div>
	)
}

function AuditEventTable({ events }: { events: Array<AuditEventRecord> }) {
	if (events.length === 0) {
		return (
			<ListFrame>
				<EmptyState
					icon={<ClockCounterClockwiseIcon size={32} />}
					title="No recorded security activity"
					description="Token changes, connected clients, deletions, and administrative changes appear here."
				/>
			</ListFrame>
		)
	}
	return (
		<RecordTable headings={["Action", "Actor", "Detail", "Time"]}>
			{events.map((event) => (
				<tr key={event.id} className={bodyRow}>
					<td className={primaryBodyCell}>{auditActionLabels[event.action] ?? event.action}</td>
					<td className={`${bodyCell} wrap-anywhere`}>
						<PhoneCaption>Actor:</PhoneCaption>
						{event.actorIdentifier ?? event.actorKind}
					</td>
					<td className={`${bodyCell} wrap-anywhere`}>
						<PhoneCaption>Detail:</PhoneCaption>
						{event.detail ?? event.targetIdentifier ?? "—"}
					</td>
					<td className={`${bodyCell} text-fine text-caption tabular-nums`}>
						<PhoneCaption>Time</PhoneCaption>
						{formatTime(event.createdAt)}
					</td>
					<td />
				</tr>
			))}
		</RecordTable>
	)
}

const sections = [
	{ key: "tokens", identifier: "api-tokens", title: "API tokens", icon: KeyIcon },
	{ key: "clients", identifier: "connected-clients", title: "Connected clients", icon: PlugsConnectedIcon },
	{ key: "trash", identifier: "trash", title: "Trash", icon: TrashIcon },
	{ key: "activity", identifier: "security-activity", title: "Security activity", icon: ClockCounterClockwiseIcon },
	{ key: "releases", identifier: "archive-releases", title: "Archive releases", icon: DownloadSimpleIcon },
] as const

function SettingsPage() {
	const { tokens, authorizedClients, registrationWindow, trashedDocuments, auditEvents } = Route.useLoaderData()
	const { origin } = useRouter()
	const [phoneSection, setPhoneSection] = useState<(typeof sections)[number]>(sections[0])
	const sectionVisibility = (key: typeof phoneSection.key) => (key === phoneSection.key ? "" : "max-md:hidden")
	return (
		<PageContent>
			<BreadcrumbTrail current="Settings" />
			<PageHeading title="Settings" subtitle={null} />
			<PageColumns
				panels={
					<nav
						aria-label="Settings sections"
						className="overflow-hidden rounded-list border border-outline bg-surface py-1.5"
					>
						{sections.map(({ identifier, title, icon: SectionIcon }) => (
							<a key={identifier} href={`#${identifier}`} className={panelRowClasses()}>
								<SectionIcon size={19} aria-hidden className="text-caption" />
								{title}
							</a>
						))}
					</nav>
				}
			>
				<label className="relative flex items-center md:hidden">
					<phoneSection.icon size={20} aria-hidden className="pointer-events-none absolute left-4 text-caption" />
					<select
						aria-label="Settings section"
						className="h-12 w-full appearance-none rounded-list border border-outline bg-surface px-12 font-medium text-heading"
						value={phoneSection.key}
						onChange={(event) => {
							const selected = sections.find(({ key }) => key === event.target.value)
							if (selected) setPhoneSection(selected)
						}}
					>
						{sections.map(({ key, title }) => (
							<option key={key} value={key}>
								{title}
							</option>
						))}
					</select>
					<CaretDownIcon size={16} aria-hidden className="pointer-events-none absolute right-4 text-caption" />
				</label>
				<section id="api-tokens" className={`flex scroll-mt-6 flex-col gap-3 md:mb-4 ${sectionVisibility("tokens")}`}>
					<div className="max-md:hidden">
						<SectionHeading>API tokens</SectionHeading>
					</div>
					<p className="max-w-[760px] text-field-label">
						Enter this archive’s address in the iPhone or Mac app and choose Connect. You can revoke each device’s
						access here.
					</p>
					<TokenTable tokens={tokens} />
					<details className="group">
						<summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium text-link hover:underline [&::-webkit-details-marker]:hidden">
							<KeyIcon size={18} aria-hidden />
							Issue an app token manually
							<CaretDownIcon size={14} className="group-open:rotate-180" aria-hidden />
						</summary>
						<TokenIssuance />
					</details>
				</section>
				<section
					id="connected-clients"
					className={`flex scroll-mt-6 flex-col gap-3 md:mb-4 ${sectionVisibility("clients")}`}
				>
					<div className="max-md:hidden">
						<SectionHeading>Connected clients</SectionHeading>
					</div>
					<p className="max-w-[760px] text-field-label">
						Claude and other Model Context Protocol clients read the archive through a one-time pairing step. Each
						client asks you once what it may read.
					</p>
					<ClientRegistrationControl
						windowState={registrationWindow}
						endpointUrl={`${origin}${MODEL_CONTEXT_PROTOCOL_PATH}`}
					/>
					<AuthorizedClientTable clients={authorizedClients} />
				</section>
				<section id="trash" className={`flex scroll-mt-6 flex-col gap-3 md:mb-4 ${sectionVisibility("trash")}`}>
					<div className="max-md:hidden">
						<SectionHeading>Trash</SectionHeading>
					</div>
					<p className="max-w-[760px] text-field-label">
						Deleted documents stay here for 30 days so you can recover them if a document was deleted by mistake. After
						30 days, Schublade permanently deletes their files and records.
					</p>
					<TrashedDocumentTable documents={trashedDocuments} />
				</section>
				<section
					id="security-activity"
					className={`flex scroll-mt-6 flex-col gap-3 md:mb-4 ${sectionVisibility("activity")}`}
				>
					<div className="max-md:hidden">
						<SectionHeading>Security activity</SectionHeading>
					</div>
					<p className="max-w-[760px] text-field-label">
						Recent token changes, connected clients, deletions, and administrative changes. Entries are removed
						automatically after 365 days.
					</p>
					<AuditEventTable events={auditEvents} />
				</section>
				<section id="archive-releases" className={`flex scroll-mt-6 flex-col gap-3 ${sectionVisibility("releases")}`}>
					<div className="max-md:hidden">
						<SectionHeading>Archive releases</SectionHeading>
					</div>
					<ReleaseMonitoringSettings />
				</section>
			</PageColumns>
		</PageContent>
	)
}
