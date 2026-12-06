import { eq } from "drizzle-orm"
import { clientRegistrationWindow } from "../database/schema"
import type { ArchiveDatabase } from "../database/client"

const SINGLE_ROW = 1
const CLIENT_REGISTRATION_WINDOW_MINUTES = 15
const CLIENT_REGISTRATION_WINDOW_MILLISECONDS = CLIENT_REGISTRATION_WINDOW_MINUTES * 60 * 1000

export interface ClientRegistrationWindowState {
	open: boolean
	openUntil: Date | null
}

/**
 * Whether unauthenticated OAuth dynamic client registration is currently open. Without a row, or
 * once open_until has passed, registration is closed so unauthenticated POST /oauth/register
 * cannot write OAUTH_KV.
 */
export async function readClientRegistrationWindow(
	database: ArchiveDatabase,
	now: Date = new Date(),
): Promise<ClientRegistrationWindowState> {
	const [record] = await database
		.select({ openUntil: clientRegistrationWindow.openUntil })
		.from(clientRegistrationWindow)
		.where(eq(clientRegistrationWindow.singleRow, SINGLE_ROW))
	if (!record?.openUntil || record.openUntil <= now) return { open: false, openUntil: null }
	return { open: true, openUntil: record.openUntil }
}

/** Opens OAuth client registration for 15 minutes from now. */
export async function openClientRegistrationWindow(
	database: ArchiveDatabase,
	now: Date = new Date(),
): Promise<ClientRegistrationWindowState> {
	const openUntil = new Date(now.getTime() + CLIENT_REGISTRATION_WINDOW_MILLISECONDS)
	await database
		.insert(clientRegistrationWindow)
		.values({ singleRow: SINGLE_ROW, openUntil })
		.onConflictDoUpdate({ target: clientRegistrationWindow.singleRow, set: { openUntil } })
	return { open: true, openUntil }
}

/** Closes OAuth client registration immediately. */
export async function closeClientRegistrationWindow(database: ArchiveDatabase): Promise<ClientRegistrationWindowState> {
	await database
		.insert(clientRegistrationWindow)
		.values({ singleRow: SINGLE_ROW, openUntil: null })
		.onConflictDoUpdate({ target: clientRegistrationWindow.singleRow, set: { openUntil: null } })
	return { open: false, openUntil: null }
}
