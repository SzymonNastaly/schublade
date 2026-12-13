import handler from "@tanstack/react-start/server-entry"
import { pruneExpiredAuditEvents } from "./archive/audit_events"
import { purgeExpiredTrashedDocuments } from "./archive/document_revision"
import { pruneApplicationAuthorizationCodes } from "./authentication/application_authorization"
import { startWaitingMailRendering } from "./ingestion/document_ingestion"
import { receiveInboundMail } from "./ingestion/inbound_mail"
import { connectDatabase } from "./database/client"
import { checkReleasesOnSchedule } from "./release_monitoring/release_monitoring"
import { createRequestDispatcher } from "./request_dispatch"
import { indexMissingDocumentsOnSchedule } from "./search/document_indexing"
import type { Caller } from "./authorization/caller_authorization"

export { ArchiveCoordinator } from "./durable_objects/archive_coordinator"
export { DocumentIngestionWorkflow } from "./workflows/document_ingestion_workflow"

declare module "@tanstack/react-router" {
	interface Register {
		// Server functions and server routes read the caller that the Worker entry established.
		server: { requestContext: { caller: Caller } }
	}
}

// `VITE_ACCESS_DEVELOPMENT_EXEMPTION=true pnpm dev` serves the application without an Access
// assertion. Builds replace `import.meta.env.DEV` with false, which removes this exemption.
const developmentExemption = import.meta.env.DEV && import.meta.env.VITE_ACCESS_DEVELOPMENT_EXEMPTION === "true"

const dispatchRequest = createRequestDispatcher(
	(request: Request, caller: Caller) => handler.fetch(request, { context: { caller } }),
	developmentExemption,
)

export default {
	fetch: (request, environment, context) => dispatchRequest(request, environment, context),
	// Only the Cron Trigger in cloudflare.config.ts invokes this handler. No request reaches it,
	// so no Access assertion applies.
	scheduled: async (controller, environment) => {
		// Each task logs its own failure instead of rejecting, so one failure does not end the run before the others finish.
		const scheduledTime = new Date(controller.scheduledTime)
		const database = connectDatabase(environment.DATABASE)
		const tasks: Array<[string, Promise<unknown>]> = [
			["search indexing", indexMissingDocumentsOnSchedule(environment)],
			["mail rendering", startWaitingMailRendering(environment)],
			["trash purge", purgeExpiredTrashedDocuments({ database, storage: environment.DOCUMENT_STORAGE }, scheduledTime)],
			["application authorization code pruning", pruneApplicationAuthorizationCodes(database, scheduledTime)],
			["audit event pruning", pruneExpiredAuditEvents(database, scheduledTime)],
			["release check", checkReleasesOnSchedule(database, scheduledTime)],
		]
		await Promise.all(
			tasks.map(([name, task]) => task.catch((error: unknown) => console.error(`Scheduled ${name} failed`, error))),
		)
	},
	// Email Routing delivers mail sent to the ingestion address. No request reaches this handler,
	// so the sender allowlist and DMARC take the place of the Access assertion.
	email: (message, environment) => receiveInboundMail(message, environment),
} satisfies ExportedHandler<Env>
