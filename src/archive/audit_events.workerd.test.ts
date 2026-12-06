import { applyD1Migrations, env, reset } from "cloudflare:test"
import { expect, inject, test } from "vitest"
import { connectDatabase } from "../database/client"
import { listRecentAuditEvents, pruneExpiredAuditEvents, recordAuditEvent } from "./audit_events"

test("audit events record newest first and prune entries older than 365 days", async () => {
	await reset()
	await applyD1Migrations(env.DATABASE, inject("databaseMigrations"))
	const database = connectDatabase(env.DATABASE)
	const oldTime = new Date("2025-10-01T10:00:00Z")
	const recentTime = new Date("2026-11-01T10:00:00Z")

	await recordAuditEvent(database, {
		actorKind: "member_session",
		actorIdentifier: "jonas@example.com",
		action: "api_token_issued",
		targetIdentifier: "token-1",
		detail: "Old token",
		createdAt: oldTime,
	})
	await recordAuditEvent(database, {
		actorKind: "api_token",
		actorIdentifier: "token-2",
		action: "document_trashed",
		targetIdentifier: "doc-1",
		createdAt: recentTime,
	})

	const beforePrune = await listRecentAuditEvents(database)
	const prunedCount = await pruneExpiredAuditEvents(database, new Date("2026-11-15T00:00:00Z"))
	const afterPrune = await listRecentAuditEvents(database)

	expect({
		beforePrune: beforePrune.map(({ actorKind, actorIdentifier, action, targetIdentifier, detail }) => ({
			actorKind,
			actorIdentifier,
			action,
			targetIdentifier,
			detail,
		})),
		prunedCount,
		afterPrune: afterPrune.map(({ action }) => action),
	}).toEqual({
		beforePrune: [
			{
				actorKind: "api_token",
				actorIdentifier: "token-2",
				action: "document_trashed",
				targetIdentifier: "doc-1",
				detail: null,
			},
			{
				actorKind: "member_session",
				actorIdentifier: "jonas@example.com",
				action: "api_token_issued",
				targetIdentifier: "token-1",
				detail: "Old token",
			},
		],
		prunedCount: 1,
		afterPrune: ["document_trashed"],
	})
})
