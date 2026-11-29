import { Switch } from "@base-ui/react/switch"
import type { ReactNode } from "react"

interface SwitchFieldProperties {
	label: ReactNode
	checked: boolean
	pending?: boolean
	onCheckedChange: (checked: boolean) => void
}

/** A switch for a setting that applies at once, with its label beside it, on Base UI. */
export function SwitchField({ label, checked, pending = false, onCheckedChange }: SwitchFieldProperties) {
	return (
		<label className="flex cursor-pointer items-center gap-3 text-body text-foreground">
			<Switch.Root
				checked={checked}
				disabled={pending}
				onCheckedChange={(next) => onCheckedChange(next)}
				className="relative flex h-6 w-10 flex-none rounded-badge border border-control-border bg-outline p-0.5 transition-colors data-[checked]:border-settings-border data-[checked]:bg-settings data-[disabled]:opacity-60"
			>
				<Switch.Thumb className="size-[18px] rounded-full bg-surface shadow-sm transition-transform data-[checked]:translate-x-4" />
			</Switch.Root>
			{label}
		</label>
	)
}
