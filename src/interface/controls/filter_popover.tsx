import { Popover } from "@base-ui/react/popover"
import { CaretDownIcon, XIcon } from "@phosphor-icons/react"
import { useState } from "react"
import type { ReactNode } from "react"

const triggerClasses =
	"inline-flex h-11 max-w-60 flex-none cursor-pointer items-center gap-1.5 rounded-control border px-3 text-body font-medium whitespace-nowrap md:h-9"

interface FilterPopoverProperties {
	label: string
	/** The value the filter applies, or undefined while it applies none. */
	value: string | undefined
	onClear: () => void
	/** The content of the popover, given a function that closes it. */
	children: (close: () => void) => ReactNode
}

/**
 * A button that names a filter and opens its controls below it. While the filter applies, the
 * button shows the value in the colours of a chip, with a button joined to it that clears it.
 */
export function FilterPopover({ label, value, onClear, children }: FilterPopoverProperties) {
	const [open, setOpen] = useState(false)
	return (
		<Popover.Root open={open} onOpenChange={setOpen}>
			<span className="inline-flex flex-none">
				<Popover.Trigger
					className={
						value === undefined
							? `${triggerClasses} border-outline bg-surface text-field-label hover:border-control-border hover:bg-inset data-[popup-open]:border-link`
							: `${triggerClasses} rounded-r-none border-chip-border bg-chip font-semibold text-link`
					}
				>
					{value === undefined ? (
						label
					) : (
						<span className="truncate">
							{label}: {value}
						</span>
					)}
					<CaretDownIcon size={13} aria-hidden className="flex-none" />
				</Popover.Trigger>
				{value !== undefined && (
					<button
						type="button"
						aria-label={`Clear the ${label} filter`}
						onClick={onClear}
						className="inline-flex h-11 w-9 flex-none cursor-pointer items-center justify-center rounded-r-control border border-l-0 border-chip-border bg-chip text-link hover:bg-inset md:h-9 md:w-8"
					>
						<XIcon size={13} aria-hidden />
					</button>
				)}
			</span>
			<Popover.Portal>
				<Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={8}>
					<Popover.Popup
						aria-label={label}
						className="flex max-h-[min(26rem,var(--available-height))] w-72 max-w-[var(--available-width)] flex-col overflow-hidden rounded-list border border-outline bg-surface text-body shadow-dialog"
					>
						{children(() => setOpen(false))}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	)
}
