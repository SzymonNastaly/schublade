import { Dialog } from "@base-ui/react/dialog"
import type { ReactNode } from "react"

interface ModalDialogProperties {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	description: ReactNode
	/** Asks about something irreversible, so a press outside the dialog does not dismiss it. */
	alert?: boolean
	children: ReactNode
}

/** A centred box from the md breakpoint upward, and a sheet along the bottom edge of a phone. */
export function ModalDialog({
	open,
	onOpenChange,
	title,
	description,
	alert = false,
	children,
}: ModalDialogProperties) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange} disablePointerDismissal={alert}>
			<Dialog.Portal>
				<Dialog.Backdrop className="fixed inset-0 bg-dialog-backdrop" />
				<Dialog.Popup
					role={alert ? "alertdialog" : "dialog"}
					className="fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-panel bg-surface pb-[env(safe-area-inset-bottom)] shadow-dialog md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[calc(100dvh-4rem)] md:w-full md:max-w-[480px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-panel md:pb-0"
				>
					<Dialog.Title className="px-5 pt-5 text-section-title font-semibold text-heading">{title}</Dialog.Title>
					<div className="flex flex-col gap-4 px-5 pt-2 pb-5">
						<Dialog.Description className="text-field-label">{description}</Dialog.Description>
						{children}
					</div>
				</Dialog.Popup>
			</Dialog.Portal>
		</Dialog.Root>
	)
}
