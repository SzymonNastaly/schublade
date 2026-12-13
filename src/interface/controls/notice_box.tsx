import { InfoIcon } from "@phosphor-icons/react"
import type { ReactNode } from "react"

export function NoticeBox({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div role="status" className="flex flex-col gap-2 rounded-list bg-chip p-4">
			<strong className="flex items-center gap-2 font-semibold wrap-anywhere text-heading">
				<InfoIcon size={20} className="text-link" aria-hidden />
				{title}
			</strong>
			{children}
		</div>
	)
}
