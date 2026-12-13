import type { ButtonHTMLAttributes, ReactNode } from "react"

export function SectionPanel({ heading, children }: { heading: string; children: ReactNode }) {
	return (
		<section aria-label={heading} className="overflow-hidden rounded-list border border-outline bg-surface">
			<h2 className="px-4 pt-4 pb-2 text-fine font-semibold wrap-anywhere text-caption">{heading}</h2>
			{children}
		</section>
	)
}

interface PanelRowAppearance {
	selected?: boolean
	destructive?: boolean
}

/** A shared row for links and actions in menus and filter popovers. */
export function panelRowClasses({ selected = false, destructive = false }: PanelRowAppearance = {}): string {
	const appearanceClasses = selected
		? "bg-chip font-semibold text-link"
		: destructive
			? "text-failure-text hover:bg-failure-badge"
			: "text-foreground hover:bg-inset"
	return `flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-4 py-2 text-left -outline-offset-2 md:min-h-10 ${appearanceClasses}`
}

interface PanelRowButtonProperties
	extends PanelRowAppearance, Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style"> {}

export function PanelRowButton({ selected, destructive, children, ...button }: PanelRowButtonProperties) {
	return (
		<button type="button" aria-pressed={selected} className={panelRowClasses({ selected, destructive })} {...button}>
			{children}
		</button>
	)
}
