import { createFileRoute } from "@tanstack/react-router"
import { env } from "cloudflare:workers"
import { authorizeOperation } from "../../authorization/caller_authorization"
import { serveDocumentRepresentation } from "../../archive/document_representation"

export const Route = createFileRoute("/api/documents/$documentId/$representation")({
	server: {
		handlers: {
			GET: ({ params, context }) => {
				authorizeOperation(context, "readArchive")
				return serveDocumentRepresentation(env, params)
			},
		},
	},
})
