# Routing performance and upstream compatibility

Measured on 2026-11-25 with Go 1.27.0, macOS arm64, Apple M4 Max, after merging
upstream master `815058015` into local merge commit `6a078f857`.

## Routing changes

The TCP muxer indexes complete, positive, exact v3 `HostSNI` rules. It finds the
first exact candidate in the sorted route order and evaluates other rules that
precede it. Provider precedence, duplicate hostnames, compound expressions,
wildcards, regular expressions, ClientIP, ALPN, negation, and legacy v2 rules
retain their matching semantics. Non-ASCII hostnames retain the original scan
when necessary to preserve Unicode case folding.

The index is built during configuration updates and read without mutations or
locks during connection matching. It adds configuration-time work and memory;
reload throughput was not measured. Matching remains proportional to the number
of relevant non-indexed rules.

TLS connections without a configured TLS fallback skip construction of the
fallback cache key, avoiding unnecessary address and ALPN formatting.

Fallback caches now account for final TCP router availability after handlers are
built. Recovery of a missing/broken service, middleware, or transport replaces
the affected cache before publishing the new router. Old routers retain separate
cache objects, unchanged routes reuse decisions, and unaffected entrypoints keep
their caches. HTTP service-only changes continue preserving routing decisions.
This recovery fix adds no connection-path work.

The HTTP fallback handler also passes router metadata to upstream's updated
observability chain, matching normal HTTP routers.

## Lookup measurements

Three 200 ms samples with 10,000 exact routes and `GOMAXPROCS=2` produced these
median results after the Unicode compatibility check:

| Lookup | Original scan | Indexed | Allocations, both |
| --- | ---: | ---: | ---: |
| Last exact hostname | 88,220 ns | 8.016 ns | 0 |
| Unknown hostname | 54,024 ns | 11.74 ns | 0 |

Other builds were running. Exact-host scan samples ranged from 77,101 to
131,051 ns; indexed samples ranged from 7.930 to 8.095 ns. Both implementations
run in the same benchmark process against the same routes.

These results measure route selection only. They do not measure TLS handshake,
backend dialing, established forwarding, reload throughput, or production
latency, and do not compare Traefik against another proxy.

## Validation

- Complete `make test-unit TESTFLAGS='-p=1'` passed with exit 0.
- Full repository golangci-lint passed with zero issues; scoped lint of the final
  server test changes also passed with zero issues.
- `make validate-files` passed; go.mod and go.sum remained unchanged.
- `make binary` passed for darwin/arm64.
- Race checks passed for TCP matching/routing and the new fallback recovery tests.
- Dashboard TypeScript, the Page test, both sidebar instance-badge tests, and
  sidebar ESLint passed.
- Missing/broken service, missing middleware, and missing transport recovery
  regressions failed before the cache fix and passed afterward.

Three watcher tests were made less scheduler-dependent without changing
production throttling. Two use synchronized, timer-free update bursts and passed
10 repeated runs. The required-provider gate is tested through completed
snapshots and passed 20 repeated runs. HTTP/3 sticky backend transport passed the
final full suite and three isolated repetitions after an earlier handshake timeout.

An obsolete upstream test expected a bare HTTP proxy to reject CONNECT. Traefik
rejects CONNECT at the entrypoint with 501. The obsolete proxy-level test was
removed, and existing HTTP/1 and HTTP/2 guard tests now also assert that rejected
requests never invoke the next handler. Production CONNECT handling is unchanged.

## Live socket checks

The rebuilt native proxy passed all 11 checks: explicit/fallback HTTP,
explicit/fallback TLS passthrough, byte preservation of 64 KiB through raw TCP
fallback, 32 cached TLS requests with eight workers, service recovery/removal
without a rule change, and adding/removing an explicit route for a cached host.

The final functional probe used ERROR logging, a 64-entry backend accept queue,
and self-signed local test certificates. An earlier DEBUG probe hit a handshake
timeout on the busy host. These checks do not establish latency under slow
logging. The harness is `/tmp/traefik-live-smoke.py`.

The standard Docker integration suite requires an unconfigured Tailscale
credential and was not run. Deployed traffic was not exercised. Embedded
dashboard assets were not regenerated for this backend validation.

## Reproduction and receipts

Supplement the repository Makefile with this temporary file:

```make
# /tmp/traefik-focused.mk
include Makefile
.PHONY: focused
focused:
	go test $(FOCUSFLAGS) $(PACKAGES)
```

Run from the repository root:

```sh
GOMAXPROCS=2 make -f /tmp/traefik-focused.mk focused PACKAGES=./pkg/muxer/tcp \
  FOCUSFLAGS='-run=NONE -bench BenchmarkHostSNILookup/10000 -benchtime=200ms -count=3'
```

Validation used CI-pinned golangci-lint 2.14.0 and misspell 0.7.0, checked against
release SHA-256 checksums, plus official ShellCheck 0.11.0, all installed under
`/tmp/traefik-validation-tools/bin` without changing the system tool installation.

Local receipts:

- `/tmp/traefik-unit-final-confirmed.log`
- `/tmp/traefik-final-lint-authorized.log`
- `/tmp/traefik-server-lint-confirmed.log`
- `/tmp/traefik-validate-files.log`
- `/tmp/traefik-fallback-recovery-race.log`
- `/tmp/traefik-final-lookup.log`
- `/tmp/traefik-live-smoke-recovery.log`
- `/tmp/traefik-build-recovery.log`
