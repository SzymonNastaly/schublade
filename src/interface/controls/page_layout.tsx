import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { Children, Fragment } from "react"
import { textLinkClasses } from "./text_link"
import type { ReactNode } from "react"

export function PageContent({ children }: { children: ReactNode }) {
	return <main className="flex flex-col gap-5 px-4 pt-5 pb-10 md:px-6 md:pt-7 lg:px-8 lg:pt-8">{children}</main>
}

/** Where the member is, from the archive down. Earlier steps are router links passed as children. */
export function BreadcrumbTrail({ current, children }: { current: string; children?: ReactNode }) {
	const separator = <CaretRightIcon aria-hidden size={14} />
	return (
		<nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-fine text-caption max-md:hidden">
			<Link to="/" className={textLinkClasses}>
				Documents
			</Link>
			{separator}
			{Children.toArray(children).map((step, position) => (
				<Fragment key={position}>
					{step}
					{separator}
				</Fragment>
			))}
			<span aria-current="page" className="min-w-0 truncate">
				{current}
			</span>
		</nav>
	)
}

export function PageHeading({ title, subtitle }: { title: string; subtitle: string | null }) {
	return (
		<div className="min-w-0 font-heading wrap-break-word">
			<h1 className="text-phone-title leading-tight font-bold tracking-tight text-heading md:text-page-title">
				{title}
			</h1>
			{subtitle !== null && (
				<p className="mt-1 text-phone-subtitle leading-snug text-caption md:text-page-subtitle">{subtitle}</p>
			)}
		</div>
	)
}

export function SectionHeading({ children }: { children: ReactNode }) {
	return <h2 className="font-heading text-section-title font-semibold text-heading">{children}</h2>
}

interface PageColumnsProperties {
	/** The panels beside the content from the lg breakpoint upward. */
	panels: ReactNode
	/** Keeps narrower windows showing the panels below the content rather than hiding them. */
	panelsFollowContent?: boolean
	children: ReactNode
}

/** A narrow column of panels beside the content on a wide window, and one column on a narrower one. */
export function PageColumns({ panels, panelsFollowContent = false, children }: PageColumnsProperties) {
	const panelColumn = (
		<aside
			className={`flex min-w-0 flex-col gap-3.5 lg:w-56 lg:flex-none ${panelsFollowContent ? "md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:items-start" : "max-lg:hidden lg:sticky lg:top-6"}`}
		>
			{panels}
		</aside>
	)
	const content = <div className="flex min-w-0 flex-1 flex-col gap-5">{children}</div>
	return panelsFollowContent ? (
		<div className="flex flex-col gap-6 lg:flex-row-reverse lg:items-start">
			{content}
			{panelColumn}
		</div>
	) : (
		<div className="flex flex-col gap-6 lg:flex-row lg:items-start">
			{panelColumn}
			{content}
		</div>
	)
}

export function ListFrame({ children }: { children: ReactNode }) {
	return <div className="@container overflow-hidden rounded-list border border-outline bg-surface">{children}</div>
}

/** The way back to the page above, where a phone has no breadcrumb. */
export function PhoneReturnBar({ to, children }: { to: "/"; children: string }) {
	return (
		<div className="-mb-3 md:hidden">
			<Link to={to} className="inline-flex min-h-11 items-center gap-1 px-4 font-medium text-link">
				<CaretLeftIcon size={17} aria-hidden /> {children}
			</Link>
		</div>
	)
}
