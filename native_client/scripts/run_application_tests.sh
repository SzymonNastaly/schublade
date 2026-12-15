#!/bin/bash
# Both Apple applications run their isolated tests from their project directory. Keep the
# full diagnostic output there, including the backtrace when a checker reports a problem.
set -euo pipefail

log=build/end_to_end_test.log
status=0
xcodebuild "$@" -configuration Debug -enableThreadSanitizer "${SCHUBLADE_THREAD_SANITIZER:-NO}" \
	-test-timeouts-enabled YES -default-test-execution-time-allowance 120 test >"$log" 2>&1 || status=$?

# Xcode can report a runtime issue in a passing test. Surface performance and layout warnings
# for review, and fail a run that reported a data race or an illegal UI call.
failures='Main Thread Checker:|WARNING: ThreadSanitizer:|SUMMARY: ThreadSanitizer:|FATAL: ThreadSanitizer:'
warnings='Thread Performance Checker:|\[WarnOnce\]|Unable to simultaneously satisfy constraints|CoreGraphics PDF has logged an error'
results='^(/.*: (error|warning)|error|warning|ld: |Test Case|[[:space:]]+Executed|\*\* TEST|Test run|Suite |Test |✔|✘)'
grep -E "$results|$warnings|$failures" "$log" || true
if [ "$status" -ne 0 ]; then
	echo "error: the application tests failed. The last lines of $log follow." >&2
	grep -v "^ *export " "$log" | tail -25 >&2
	exit "$status"
fi
if grep -Eq "$failures" "$log"; then
	echo "error: a runtime checker reported a threading problem. See $log for the backtrace." >&2
	exit 1
fi
