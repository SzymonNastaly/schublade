import { Tabs } from "@base-ui/react/tabs"
import { ListFrame } from "./page_layout"
import type { ReactNode } from "react"

const frameTabClasses =
	"inline-flex h-11 flex-none cursor-pointer items-center justify-center gap-2 rounded-field px-3 text-body font-medium whitespace-nowrap text-caption -outline-offset-2 hover:text-heading data-[active]:bg-surface data-[active]:text-heading data-[active]:shadow-thumbnail md:h-8"

const frameTabRowClasses =
	"mb-3 flex w-fit max-w-full gap-1 overflow-x-auto rounded-list bg-inset p-1 [scrollbar-width:none]"

interface ContentTab {
	value: string
	label: string
	content: ReactNode
	/** Keeps expensive content, such as a drawn PDF, alive while another tab is open. */
	stayMounted?: boolean
}

/** A segmented control that shows one panel at a time. */
export function ContentTabs({ tabs }: { tabs: Array<ContentTab> }) {
	return (
		<Tabs.Root defaultValue={tabs[0]?.value}>
			<Tabs.List className={frameTabRowClasses}>
				{tabs.map((tab) => (
					<Tabs.Tab key={tab.value} value={tab.value} className={frameTabClasses}>
						{tab.label}
					</Tabs.Tab>
				))}
			</Tabs.List>
			<ListFrame>
				{tabs.map((tab) => (
					<Tabs.Panel key={tab.value} value={tab.value} keepMounted={tab.stayMounted} className="data-[hidden]:hidden">
						{tab.content}
					</Tabs.Panel>
				))}
			</ListFrame>
		</Tabs.Root>
	)
}
