---
title: "Traefik Codebase Tour for Java Developers"
description: "Learn the Go basics and follow an HTTP request through the Traefik source code, with comparisons to Java."
---

# Codebase Tour for Java Developers

Learn Go While Reading Traefik
{: .subtitle }

This guide assumes that you can read Java but have not used Go before.
It does not try to explain every package in Traefik.
Instead, it gives you a map of the project and then follows one small feature from configuration to execution and tests.

Keep the source files open while reading this page.
The links point to the code discussed in each section.

## The Big Picture

Traefik is a reverse proxy.
A client sends an HTTP request to Traefik, and Traefik decides which backend application should receive it.

At request time, the important objects are connected in this order:

```text
Client -> EntryPoint -> Router -> Middleware chain -> Service -> Backend
```

- An **EntryPoint** listens for network traffic, similar to a configured connector in a Java web server.
- A **Router** checks rules such as the host or URL path.
- A **Middleware** changes or rejects a request or response. It is similar to a Jakarta Servlet `Filter`.
- A **Service** load-balances requests between backend servers.
- A **Provider** reads routing configuration from a source such as Docker, Kubernetes, or a file.

There are two configuration domains in the code:

- **Install configuration** is read at startup. Its Go types live in [`pkg/config/static`](https://github.com/traefik/traefik/tree/master/pkg/config/static).
- **Routing configuration** can change while Traefik is running. Its Go types live in [`pkg/config/dynamic`](https://github.com/traefik/traefik/tree/master/pkg/config/dynamic).

The source code calls these domains `static` and `dynamic` respectively.

## A Small Go-to-Java Dictionary

Go uses fewer language features than Java, but some familiar ideas have different syntax.

| Go | Rough Java comparison | Important difference |
| --- | --- | --- |
| `package stripprefix` | `package org.example.stripprefix;` | Every file in one directory normally belongs to the same package. |
| `import "net/http"` | `import java.net.http.*;` | An imported package is usually referenced by its last path element, such as `http`. |
| `type Server struct { ... }` | `class Server { ... }` | A struct stores data; Go has no classes or inheritance. |
| `func New(...)` | A constructor or static factory | `New` is an ordinary function, not a language keyword. |
| `func (s *Server) Start()` | `server.start()` | `(s *Server)` is the method receiver, similar to `this`. |
| `type Handler interface { ... }` | `interface Handler { ... }` | A type implements an interface automatically when it has the required methods. |
| `[]string` | `List<String>` or `String[]` | This is a slice: a small view over an array that can grow. |
| `map[string]*Router` | `Map<String, Router>` | `*Router` is a pointer to a `Router`. |
| `nil` | `null` | Slices, maps, pointers, functions, channels, and interfaces can be `nil`. |
| `value, ok := items[key]` | `containsKey` plus `get` | `ok` reports whether the map contained the key. |
| `value, err := work()` | `try { work(); }` | Errors are returned as values instead of being thrown as exceptions. |
| `defer resource.Close()` | `try`-with-resources or `finally` | The call runs when the surrounding function returns. |
| `go work()` | Starting a thread or executor task | This starts a lightweight goroutine. |
| `context.Context` | Cancellation token plus request-scoped metadata | It is passed explicitly, normally as the first parameter. |

### Variables and short declarations

Go can infer a local variable's type:

```go
name := "api"       // Similar to: var name = "api" in modern Java.
count := 3           // count has type int.
var enabled bool     // The zero value is false.
```

`:=` declares at least one new variable.
`=` assigns to variables that already exist.

Go gives every variable a zero value.
Numbers start at `0`, booleans at `false`, strings at `""`, and pointers at `nil`.

### Pointers without pointer arithmetic

```go
config *dynamic.StripPrefix
```

The `*` means that `config` refers to a `StripPrefix` value rather than containing a copy.
This is close to a Java object reference.
Unlike C, ordinary Go code cannot perform pointer arithmetic.

In an expression, `*config` reads the value referred to by the pointer.
`&value` creates a pointer to `value`.

### Structs instead of classes

```go
type stripPrefix struct {
    next     http.Handler
    prefixes []string
    name     string
}
```

Read this as a small Java class with three fields.
The lowercase name makes the type private to its package.
An uppercase name, such as `StripPrefix`, is exported and can be used by other packages.
Go applies this uppercase rule to types, functions, methods, and fields.

There are no constructors built into the language.
Packages commonly provide a function named `New`:

```go
func New(...) (http.Handler, error) {
    return &stripPrefix{next: next, prefixes: prefixes}, nil
}
```

The function returns two values: a handler and an error.
The leading `&` returns a pointer to the new struct.
Named fields make the struct literal readable and independent of field order.

### Interfaces use implicit implementation

The standard library defines an HTTP handler approximately like this:

```go
type Handler interface {
    ServeHTTP(ResponseWriter, *Request)
}
```

Any type with a matching `ServeHTTP` method is an `http.Handler`.
It does not write `implements Handler`.
This loose coupling is used heavily by Traefik's middleware chain.

### Errors are ordinary values

The usual Go pattern is:

```go
handler, err := buildHandler()
if err != nil {
    return fmt.Errorf("building handler: %w", err)
}
```

This is the Go equivalent of letting an exception move up the call stack while adding context.
`%w` wraps the original error so callers can still inspect it.
Do not ignore an error unless the code deliberately has nothing useful to do with it.

## Repository Map

Start with these directories:

```text
cmd/traefik/          Program entry point and startup wiring.
pkg/config/static/    Install configuration types.
pkg/config/dynamic/   Routing configuration types.
pkg/provider/         Docker, Kubernetes, file, and other configuration sources.
pkg/server/           Configuration processing and router/middleware/service assembly.
pkg/middlewares/      HTTP and TCP middleware implementations.
pkg/proxy/            Code that sends requests to backends.
integration/          End-to-end tests and their fixtures.
webui/                React dashboard source.
docs/content/         Public documentation source.
```

Do not begin by reading every line of [`cmd/traefik/traefik.go`](https://github.com/traefik/traefik/blob/master/cmd/traefik/traefik.go).
It is the composition root, so it imports and connects many subsystems at once.
First learn one small package, then return to startup with a mental map.

## How Traefik Starts

The entry point is `main()` in [`cmd/traefik/traefik.go`](https://github.com/traefik/traefik/blob/master/cmd/traefik/traefik.go).
At a high level it does the following:

1. `cmd.NewTraefikConfiguration()` creates the root install-configuration value.
2. Resource loaders read configuration from a file, command-line flags, and environment variables.
3. The CLI registers the main command plus the `healthcheck` and `version` subcommands.
4. The main command calls `runCmd`.
5. `runCmd` creates a cancellable context for `SIGINT` and `SIGTERM`, configures logging, validates configuration, and builds the server.
6. `svr.Start(ctx)` starts the listeners and configuration machinery.
7. `svr.Wait()` blocks until shutdown, and the deferred `svr.Close()` cleans up.

This startup style is similar to a Java `main` method that builds an application context by hand.
Go projects often prefer explicit constructor calls over annotation-based dependency injection.

This line is worth understanding:

```go
ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
defer cancel()
```

`signal.NotifyContext` returns two values.
The context becomes cancelled when the process receives a shutdown signal.
Passing that context downward lets long-running work stop cooperatively.
`defer cancel()` guarantees cleanup when `runCmd` returns.

## Follow One Feature: StripPrefix

`StripPrefix` removes a configured prefix before a request reaches a backend.
For example, it can change `/api/users` into `/users`.

This one feature crosses the same layers as most other HTTP middlewares:

```text
User configuration
    -> dynamic.StripPrefix configuration struct
    -> server middleware Builder
    -> stripprefix.New constructor
    -> stripPrefix.ServeHTTP for every request
    -> next handler in the chain
```

### 1. Configuration becomes a Go struct

Open [`pkg/config/dynamic/middlewares.go`](https://github.com/traefik/traefik/blob/master/pkg/config/dynamic/middlewares.go) and find `type StripPrefix struct`:

```go
type StripPrefix struct {
    Prefixes   []string `json:"prefixes,omitempty" toml:"prefixes,omitempty" yaml:"prefixes,omitempty" export:"true"`
    ForceSlash *bool    `json:"forceSlash,omitempty" toml:"forceSlash,omitempty" yaml:"forceSlash,omitempty" export:"true"`
}
```

Simple reading:

- `Prefixes []string` is a list of strings.
- Text in backticks contains struct tags. Libraries use these tags to map fields to JSON, TOML, and YAML names.
- `omitempty` allows a zero-valued field to be left out when encoding.
- `ForceSlash *bool` is a pointer because three states matter: not configured, explicitly `false`, and explicitly `true`.
- `ForceSlash` remains only for backward compatibility and is deprecated.

The routing configuration contains maps of routers, services, and middlewares in [`pkg/config/dynamic/http_config.go`](https://github.com/traefik/traefik/blob/master/pkg/config/dynamic/http_config.go).
A map such as `map[string]*Router` is roughly a Java `Map<String, Router>`.

### 2. The builder selects an implementation

Open [`pkg/server/middleware/middlewares.go`](https://github.com/traefik/traefik/blob/master/pkg/server/middleware/middlewares.go) and find the `// StripPrefix` section.

The important part is:

```go
if config.StripPrefix != nil {
    if middleware != nil {
        return nil, badConf
    }
    middleware = func(next http.Handler) (http.Handler, error) {
        return stripprefix.New(ctx, next, *config.StripPrefix, middlewareName)
    }
}
```

Read it as:

1. Check whether this middleware configuration contains `StripPrefix` settings.
2. Reject the configuration if another middleware type was already selected.
3. Create a function that will wrap the next HTTP handler.
4. Pass the configuration value to `stripprefix.New`.

The anonymous function is close to a Java lambda implementing a functional interface.
The variable `next` is the next filter or final handler in the chain.

### 3. The constructor prepares reusable state

Open [`pkg/middlewares/stripprefix/strip_prefix.go`](https://github.com/traefik/traefik/blob/master/pkg/middlewares/stripprefix/strip_prefix.go).

The `New` function runs while the middleware chain is built, not once per request.
It:

1. Gets a logger containing the middleware name and type.
2. Warns if the deprecated `ForceSlash` option is present.
3. Removes surrounding spaces from every configured prefix.
4. Returns a `stripPrefix` value holding the cleaned prefixes and `next` handler.

This separation matters.
Work that depends only on configuration should normally happen in `New`; request-specific work belongs in `ServeHTTP`.

The loop uses Go's `range` syntax:

```go
for i, p := range config.Prefixes {
    prefixes[i] = strings.TrimSpace(p)
}
```

`range` returns the index and a copy of the value for each slice element.
The blank identifier `_` can discard an unwanted result, for example `for _, prefix := range prefixes`.

### 4. ServeHTTP processes one request

`ServeHTTP` makes `*stripPrefix` satisfy the `http.Handler` interface:

```go
func (s *stripPrefix) ServeHTTP(rw http.ResponseWriter, req *http.Request)
```

Java-like reading:

```java
void serveHTTP(ResponseWriter rw, Request req)
```

For every configured prefix, the method:

1. Checks `strings.HasPrefix(req.URL.Path, prefix)`.
2. Removes the first matching prefix from the decoded URL path.
3. Updates the raw encoded path when one exists.
4. Rejects a path when normalization would change its meaning.
5. Adds the original prefix to `X-Forwarded-Prefix`.
6. Updates `RequestURI` and stops looking for another prefix.
7. Calls `s.next.ServeHTTP(rw, req)` so the request continues through the chain.

That final call is equivalent to `filterChain.doFilter(request, response)` in a Java Servlet filter.
Forgetting it would stop the request unless the middleware had already written a response intentionally.

The receiver is `s *stripPrefix`, not `s stripPrefix`.
A pointer receiver avoids copying the struct and gives every method the same middleware instance.

### 5. Context carries request lifetime and logging data

The constructor receives a `context.Context`, and each HTTP request has its own context available through `req.Context()`.
Traefik uses it for cancellation and request-scoped values such as logger fields.

Follow these rules when adding code:

- Put `ctx context.Context` first in a function's parameters.
- Pass the caller's context onward.
- In a request path, do not replace it with `context.Background()`.
- Do not store a context permanently inside a struct unless the surrounding design specifically requires it.

This is more explicit than Java thread-local request state: the context is visible in function signatures and must be propagated.

## How the Unit Test Works

Open [`pkg/middlewares/stripprefix/strip_prefix_test.go`](https://github.com/traefik/traefik/blob/master/pkg/middlewares/stripprefix/strip_prefix_test.go).

Go tests live beside their package and use filenames ending in `_test.go`.
Functions beginning with `Test` are discovered by `go test`.

`TestStripPrefix` is a table-driven test.
Instead of creating a separate method for every input, it declares a slice of anonymous structs:

```go
testCases := []struct {
    desc               string
    config             dynamic.StripPrefix
    path               string
    expectedStatusCode int
    expectedPath       string
}{
    {
        desc:               "prefix and path matching",
        config:             dynamic.StripPrefix{Prefixes: []string{"/stat"}},
        path:               "/stat",
        expectedStatusCode: http.StatusOK,
        expectedPath:       "",
    },
}
```

This is similar to a JUnit parameterized test.
Each entry states its input and expected output together.

The outer loop calls `t.Run(test.desc, ...)`, which creates a named subtest.
`t.Parallel()` allows independent cases to run concurrently.
Parallel tests must not mutate shared data.

The test's `next` handler records the request it receives:

```go
next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
    actualPath = r.URL.Path
})
```

`http.HandlerFunc` is an adapter.
It gives the anonymous function a `ServeHTTP` method, so it can be used as an `http.Handler`.
This is similar to passing a Java lambda where a single-method interface is expected.

Traefik tests use two assertion styles:

- `require.NoError(t, err)` stops the current test because later checks cannot safely continue.
- `assert.Equal(t, expected, actual)` reports a failure but lets independent checks continue.

Run only this package while learning:

```bash
go test ./pkg/middlewares/stripprefix
```

Run only the main test with verbose output:

```bash
go test -v ./pkg/middlewares/stripprefix -run '^TestStripPrefix$'
```

## A Safe First Learning Exercise

Do this in a temporary branch so you can freely experiment.

1. Add a test case to `TestStripPrefix` with prefix `/api` and path `/api/products/42`.
2. Predict the path and `X-Forwarded-Prefix` value before running the test.
3. Run the focused package test.
4. Temporarily change the expected value and read the failure output.
5. Restore the correct expectation.
6. Use a debugger or a temporary local breakpoint in `ServeHTTP` to inspect `req.URL.Path` before and after stripping.

The correct result is path `/products/42` and header `/api`.
This exercise touches slices, struct literals, HTTP handlers, table-driven tests, and assertions without changing production behavior.

## How to Approach a Real Change

For a middleware change, use this order:

1. Read two or three neighboring middleware packages to learn the local pattern.
2. Find the configuration type in `pkg/config/dynamic`.
3. Find where `pkg/server/middleware` builds the runtime implementation.
4. Write or update a focused test before changing behavior.
5. Make the smallest production change that satisfies the test.
6. Run the focused test repeatedly while iterating.
7. Run `make fmt` after editing Go.
8. Run `make lint` and `make validate-files` before proposing the change.
9. Update user-facing documentation when behavior or configuration changes.

Avoid editing files named `zz_generated*.go`, generated Kubernetes clients, or `webui/static` by hand.
Use the repository's generation targets instead.

## Reading Go Without Getting Lost

When you open an unfamiliar function, answer these questions in order:

1. What package is this file in?
2. Which arguments are inputs, and which returned values are outputs?
3. Which values can be `nil`?
4. Is this code run once during construction or once per request?
5. Which interfaces does the type satisfy?
6. Where does the code call the next layer?
7. How is an error returned or wrapped?
8. Which test names mention this function or type?

Useful searches from the repository root include:

```bash
# Find the declaration of a type.
rg 'type StripPrefix struct'

# Find calls to a constructor.
rg 'stripprefix\.New'

# Find tests and configuration that mention the feature.
rg 'StripPrefix' pkg integration

# List the files in one package.
rg --files pkg/middlewares/stripprefix
```

## What to Learn Next

After the `StripPrefix` walkthrough, continue in this order:

1. Read another small middleware such as `AddPrefix` or `ReplacePath` and compare its constructor, handler, and tests.
2. Read `BuildMiddlewareChain` in `pkg/server/middleware/middlewares.go` to see how multiple handlers are ordered.
3. Read the `Router` and `Service` structs in `pkg/config/dynamic/http_config.go`.
4. Choose one provider under `pkg/provider` and trace how it creates routing configuration.
5. Return to `setupServer` in `cmd/traefik/traefik.go` and identify the components you now recognize.
6. Read [`Building and Testing`](building-testing.md) before running broader test suites.

You do not need to understand the entire repository before contributing.
Follow one value from configuration to runtime behavior to its test, then widen the path one layer at a time.
