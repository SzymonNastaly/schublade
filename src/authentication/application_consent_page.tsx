import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight"
import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle"
import { DeviceMobileIcon } from "@phosphor-icons/react/dist/ssr/DeviceMobile"
import { LaptopIcon } from "@phosphor-icons/react/dist/ssr/Laptop"
import { LockKeyIcon } from "@phosphor-icons/react/dist/ssr/LockKey"
import { renderToStaticMarkup } from "react-dom/server"

const styles = `
:root { color-scheme: light dark; font: 17px/1.4 system-ui, sans-serif; color: #1c2b3f;
  --surface: #fff; --group: #eef1f5; --rule: #d2d9e3; --caption: #5a6472; --link: #0b57b0; }
body { margin: 0; background: var(--surface); }
main { background: var(--surface); max-width: 24rem; margin: auto; padding: 1.5rem 1.25rem; }
header { text-align: center; }
.emblems, .device, .lock, label, summary, footer { display: flex; align-items: center; }
.emblems, .device, .lock { justify-content: center; }
.emblems { color: var(--link); }
.device { background: var(--group); height: 56px; width: 56px; border-radius: 12px; }
.lock { gap: 6px; margin: 0 8px; }
.lock::before, .lock::after { content: ''; width: 18px; border-top: 2px dotted var(--rule); }
h1 { font-size: 28px; letter-spacing: -.025em; line-height: 1.2; margin: 1rem 0 .25rem; }
strong { color: var(--link); overflow-wrap: anywhere; }
p { color: var(--caption); margin: .75rem auto 1.25rem; max-width: 20rem; text-wrap: balance; }
section { border-radius: 12px; background: var(--group); padding: 0 1rem; }
label, summary, .required { min-height: 3rem; padding: .25rem 0; gap: .75rem; }
.required { display: flex; align-items: center; border-bottom: 1px solid var(--rule); }
.required svg { color: var(--link); flex-shrink: 0; }
label, summary, button, select, input[type=checkbox] { cursor: pointer; }
input[type=checkbox] { flex: none; width: 22px; height: 22px; margin: 0; accent-color: #0b5cbf; }
summary { justify-content: space-between; list-style: none; color: var(--link); padding-inline: .25rem; }
summary::-webkit-details-marker { display:none; }
details[open] svg { transform: rotate(90deg); }
details label { justify-content: space-between; }
input, select, button { font: inherit; color: inherit; background: var(--surface); box-sizing: border-box; }
input[type=text],select { padding: .5rem; border: 1px solid var(--rule); border-radius: 8px; width: 60%; }
small { display: block; color: var(--caption); padding: .25rem; }
footer { margin-top: 1.25rem; gap: .75rem; }
button { border-radius: 12px; border: none; min-height: 3rem; font-weight: 600; width: 100%; background: var(--group); }
button[value=approve] { background: #0b5cbf; color: white; }
button:active { opacity: .8; }
@media (min-width: 36rem) {
  body { background: var(--group); padding: clamp(2rem, 10vh, 6rem) 1rem; }
  main { border: 1px solid var(--rule); border-radius: 12px; padding: 2rem; }
}
@media (prefers-color-scheme: dark) {
  :root { color: #fff; --surface: #111820; --group: #1c2b3f; --rule: #3b4a5e; --caption: #d2d9e3; --link: #b3d2f2; }
}
`

/** Plain HTML so the browser approval needs no scripts or third-party resources. */
export function renderApplicationConsent(host: string, device: string, handle: string) {
	const DeviceIcon = device === "iPhone" ? DeviceMobileIcon : LaptopIcon
	return (
		"<!doctype html>" +
		renderToStaticMarkup(
			<html lang="en">
				<head>
					<meta charSet="utf-8" />
					<meta name="viewport" content="width=device-width, initial-scale=1" />
					<meta name="referrer" content="same-origin" />
					<title>Connect Schublade</title>
					<style dangerouslySetInnerHTML={{ __html: styles }} />
				</head>
				<body>
					<main>
						<header>
							<div className="emblems" aria-hidden="true">
								<img src="/application_icon.svg" width="56" height="56" alt="" />
								<span className="lock">
									<LockKeyIcon size={20} weight="fill" />
								</span>
								<span className="device">
									<DeviceIcon size={36} />
								</span>
							</div>
							<h1>Connect this {device}?</h1>
							<strong>{host}</strong>
							<p>Only allow access if you started this request in Schublade on this {device}.</p>
						</header>
						<form method="post">
							<input type="hidden" name="handle" value={handle} />
							<section aria-label="Document permissions">
								<div className="required">
									<CheckCircleIcon size={22} weight="fill" aria-hidden="true" />
									Read and add documents
								</div>
								<label>
									<input name="level" type="checkbox" value="administer" defaultChecked />
									Also allow category changes and deletion
								</label>
							</section>
							<details>
								<summary>
									Device name and expiration
									<CaretRightIcon size={18} aria-hidden="true" />
								</summary>
								<label>
									Name
									<input
										type="text"
										name="description"
										defaultValue={`Schublade on ${device}`}
										maxLength={200}
										autoComplete="off"
									/>
								</label>
								<label>
									Expires
									<select name="expiration" defaultValue="never">
										<option value="never">Never</option>
										<option value="30">In 30 days</option>
										<option value="90">In 90 days</option>
										<option value="365">In 1 year</option>
									</select>
								</label>
							</details>
							<small>
								Access continues until it expires or you revoke it in Settings. Documents saved on this {device} stay
								available offline.
							</small>
							<footer>
								<button name="decision" value="deny" formNoValidate>
									Cancel
								</button>
								<button name="decision" value="approve">
									Allow
								</button>
							</footer>
						</form>
					</main>
				</body>
			</html>,
		)
	)
}
