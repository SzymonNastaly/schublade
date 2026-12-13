import { Link } from "@tanstack/react-router"

/** The same application icon as the sign-in page and the installed web app. */
export function ApplicationLogo() {
	return (
		<Link
			to="/"
			aria-label="Schublade, all documents"
			className="inline-flex min-h-11 items-center gap-2.5 rounded-control text-page-subtitle font-semibold tracking-tight text-heading"
		>
			<img src="/application_icon.svg" width={36} height={36} alt="" />
			Schublade
		</Link>
	)
}
