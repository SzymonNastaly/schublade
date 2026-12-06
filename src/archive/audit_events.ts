import { desc, lte } from "drizzle-orm"
import { auditEvents } from "../database/schema"
import type { Caller } from "../authorization/caller_authorization"
import type { ArchiveDatabase } from "../database/client"
import type { AuditActorKind } from "../database/schema"

const AUDIT_EVENT_RETENTION_DAYS = 365
const AUDIT_EVENT_RETENTION_MILLISECONDS = AUDIT_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000
const DEFAULT_AUDIT_EVENT_LIMIT = 25

export interface AuditEventRecord {
	id: string
	actorKind: AuditActorKind
	actorIdentifier: string | null
	action: string
	targetIdentifier: string | null
	detail: string | null
	createdAt: Date
}

export interface AuditEventInput {
	actorKind: AuditActorKind
	actorIdentifier?: string | null
	action: string
	targetIdentifier?: string | null
	detail?: string | null
	createdAt?: Date
}

export function auditActorFromCaller(caller: Caller): { actorKind: AuditActorKind; actorIdentifier: string | null } {
	switch (caller.kind) {
		case "member_session":
			return { actorKind: "member_session", actorIdentifier: caller.memberEmail ?? null }
		case "api_token":
			return { actorKind: "api_token", actorIdentifier: caller.tokenId }
		case "oauth_grant":
		case "inbound_mail":
			return { actorKind: "system", actorIdentifier: null }
	}
}

export async function recordAuditEvent(database: ArchiveDatabase, event: AuditEventInput): Promise<void> {
	await database.insert(auditEvents).values({
		actorKind: event.actorKind,
		actorIdentifier: event.actorIdentifier ?? null,
		action: event.action,
		targetIdentifier: event.targetIdentifier ?? null,
		detail: event.detail ?? null,
		...(event.createdAt !== undefined && { createdAt: event.createdAt }),
	})
}

export async function listRecentAuditEvents(
	database: ArchiveDatabase,
	limit: number = DEFAULT_AUDIT_EVENT_LIMIT,
): Promise<Array<AuditEventRecord>> {
	return database
		.select({
			id: auditEvents.id,
			actorKind: auditEvents.actorKind,
			actorIdentifier: auditEvents.actorIdentifier,
			action: auditEvents.action,
			targetIdentifier: auditEvents.targetIdentifier,
			detail: auditEvents.detail,
			createdAt: auditEvents.createdAt,
		})
		.from(auditEvents)
		.orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
		.limit(limit)
}

/** Deletes audit events older than AUDIT_EVENT_RETENTION_DAYS so the table stays bounded. */
export async function pruneExpiredAuditEvents(database: ArchiveDatabase, now: Date = new Date()): Promise<number> {
	const cutoff = new Date(now.getTime() - AUDIT_EVENT_RETENTION_MILLISECONDS)
	const deleted = await database
		.delete(auditEvents)
		.where(lte(auditEvents.createdAt, cutoff))
		.returning({ id: auditEvents.id })
	return deleted.length
}
