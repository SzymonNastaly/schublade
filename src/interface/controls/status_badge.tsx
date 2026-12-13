import type { ReactNode } from "react"

export type BadgeTone = "processing" | "failure" | "success" | "neutral"

const toneClasses: Record<BadgeTone, string> = {
	processing: "bg-chip text-link",
	failure: "bg-failure-badge text-failure-text",
	success: "bg-success-badge text-success",
	neutral: "bg-inset text-field-label",
}

export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
	return (
		<span
			className={`inline-block rounded-full px-2.5 py-0.5 text-fine font-medium whitespace-nowrap ${toneClasses[tone]}`}
		>
			{children}
		</span>
	)
}
