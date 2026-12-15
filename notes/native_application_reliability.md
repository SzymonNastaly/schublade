# Reliability checks for Schublade on Mac and iPhone

Start with the action a person takes. Follow it through the system callback, the local files, the Rust core, and the answer that the person sees. Use the rows below that apply to the change. When a defect turns up, check the other clients and extensions that use the same mechanism. Keep a test of the failing interaction in the normal suite.

## Checks during development

| What can fail | How to exercise it | What to verify |
| --- | --- | --- |
| A framework calls Swift on its own thread | Inspect delegates, Objective-C entry points, escaping closures and drawing providers. For a callback that can run off the main thread, invoke it there. For deferred drawing, request the actual pixels or color components. | No isolation trap. A synchronous callback needs only immutable or synchronized data. UI work returns to the main actor. See `DeferredDrawingTests` and the Mac test's `verifyDraggedOriginal`. |
| Work finishes late, twice, or out of order | Change selection during a load, close the window or sheet, cancel an upload, replace a token in flight, then deliver the earlier result. | Check the current identity again after suspension. No stale change reaches the new selection. A system completion runs once. See `SubmissionTransferTests` and `SubmissionQueueTests`. |
| The network or the original disappears | With the scripted archive, interrupt a reply, refuse the token, repeat a submission and request an uncached original offline. | The interface stays responsive. Cached files still open, pending uploads survive, and a retry creates no duplicate. Check the Rust replica and collector scenarios as well as both applications. |
| A file handoff fails | Use a missing source, an existing destination, a directory, and a read-only cached PDF. Try a misleading extension. Compare the received bytes, name, type and permissions. | A failed replacement leaves previous work intact. An exported copy is writable. A temporary provider URL is copied while valid. See `OriginalFileCopyTests` and `ShareIntakeTests`. |
| A process stops while saving | Reopen a temporary queue with a partly written entry, a misplaced manifest and an outstanding upload. Deliver an old answer after the new one. | Publish only complete entries with unique identities. An old answer cannot erase an accepted one. Test with disposable data and keep recoverable originals. |
| A long operation consumes the interface or memory | Use a large scan, many pages, a batch of shared files and a rapid sequence of searches. Check cancellation, peak memory and whether the window still responds. | Keep expensive decoding and recognition off the main actor. Leave recognition to the application when an extension receives a scan. Bound waits and concurrency. |
| Controls become inaccessible | Try the narrowest window, a visible keyboard, long names, the largest text size, dark appearance and Reduce Motion. Navigate by keyboard and VoiceOver. | The primary action, failure explanation and means of recovery remain reachable. See `DocumentRowTests`, `ConnectionFormTests` and the Mac window and keyboard tests. |

### Recognizing a Swift isolation failure

If a stack contains `_dispatch_assert_queue_fail` and `_checkExpectedExecutor`, record the queue and the first application frame. Inspect what the compiler inferred for **that method or closure**. A class marked `nonisolated` can still inherit a protocol requirement's `@MainActor`. A closure created on the main actor can inherit it even if it reads no view. A task launched inside that closure is too late to prevent the entry check.

Compare the SDK declaration with the documented and observed calling thread. Make the individual callback safe for that thread, using an explicit `nonisolated` witness or a `@Sendable` closure where appropriate. Keep UI-only callbacks on the main actor. Exercise the callback in a host test. A clean build or a clean Thread Sanitizer run alone cannot establish that the framework will enter Swift on the expected actor.

## Running the checks

Run from the repository root, one command at a time. The runner copies the checkout to the same build account for each command. The normal checks compile Release and test Debug in isolation against a scripted archive. The iPhone device build is unsigned.

```bash
scripts/execute_on_macintosh.sh native_client/macintosh_application/scripts/check_application.sh
scripts/execute_on_macintosh.sh native_client/iphone_application/scripts/check_application.sh
```

For changes to callbacks or shared state, repeat with Thread Sanitizer. To cover another installed iOS version, select its simulator identifier from the list. An omitted `APPLICATION_TEST_SIMULATOR` selects the first available iPhone.

```bash
scripts/execute_on_macintosh.sh env SCHUBLADE_THREAD_SANITIZER=YES native_client/macintosh_application/scripts/check_application.sh
ssh mac 'xcrun simctl list devices available'
scripts/execute_on_macintosh.sh env SCHUBLADE_THREAD_SANITIZER=YES APPLICATION_TEST_SIMULATOR="<simulator identifier>" native_client/iphone_application/scripts/check_application.sh
```

The test runner keeps the latest output in each application's `build/end_to_end_test.log` on the Mac. It fails on test errors, Main Thread Checker violations and Thread Sanitizer reports. Inspect performance and layout warnings in the log and the result bundle under `build/Logs/Test`. Record the triggering action and the first relevant stack frame.

## Checks that need the running product

Record the build, OS, device, outcome and remaining gaps. Use test documents and an isolated archive. A successful simulator test does not cover these steps.

- **Mac** — Drag a cached and an uncached PDF to Finder and a compose window. Cancel a drag. Exercise Quick Look while changing selection, close and reopen the window, then sleep and wake during collection.
- **iPhone** — Share from Files and Safari, scan with the camera, lock the phone during an upload and reopen it after background delivery. Check the App Group and Keychain handoff between the extension and the application on a signed device.
- **Both** — Launch without a debugger. Exercise a fresh installation and an upgrade with pending work. Go offline and reconnect, revoke and replace a test token, and verify that an interrupted operation can resume. Check the oldest supported system available and the current one. Record any untested versions explicitly.

## Sources

The [Swift migration guide on dynamic isolation](https://www.swift.org/migration/documentation/swift-6-concurrency-migration-guide/incrementaladoption/) explains why a framework callback can trap. Apple's [file promise example](https://developer.apple.com/documentation/appkit/supporting-drag-and-drop-through-file-promises) and [image drawing contract](https://developer.apple.com/documentation/appkit/nsimage/init%28size%3Aflipped%3Adrawinghandler%3A%29) describe two concrete cases. Apple's guides to [runtime diagnostics](https://developer.apple.com/documentation/xcode/diagnosing-memory-thread-and-crash-issues-early), [performance issues](https://developer.apple.com/documentation/xcode/diagnosing-performance-issues-early) and [testing a release build](https://developer.apple.com/documentation/xcode/testing-a-release-build) cover the remaining test conditions.
