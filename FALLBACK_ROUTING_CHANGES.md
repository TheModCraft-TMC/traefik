# Fallback Routing Changes

## What changed

This local Traefik build adds explicit fallback routing for HTTP and TCP/TLS.

HTTP routers can now be configured as fallback routers:

```yaml
http:
  routers:
    npm-http-fallback:
      entryPoints:
        - web
      fallback: true
      service: npm-service
```

TCP routers can now be configured as fallback routers:

```yaml
tcp:
  routers:
    npm-tls-fallback:
      entryPoints:
        - websecure
      fallback: true
      service: npm-tls-service
      tls:
        passthrough: true
```

The fallback router has no rule. It is only used when no normal router on the entryPoint matches.

## HTTP behavior

For HTTP, the fallback handler becomes the default handler for the entryPoint muxer.

That means:

```text
Request arrives on web :80
-> normal HTTP routers are checked first
-> if none match, fallback router handles the request
-> fallback service forwards to NPM
```

Example access log when fallback is used:

```json
"RouterName":"npm-http-fallback@file"
```

If a request should have matched a normal router but shows `npm-http-fallback@file`, the normal router rule or entryPoint setup is wrong.

## TLS behavior

For TLS passthrough fallback, unmatched TLS traffic on the entryPoint can be forwarded to the fallback TCP service.

That means:

```text
TLS connection arrives on websecure :443
-> Traefik checks known TCP/TLS routes first
-> if none match, TLS fallback forwards the raw stream
-> fallback service forwards to NPM :443
```

The TLS fallback router must use passthrough:

```yaml
tls:
  passthrough: true
```

## Why WRR logs appear

The fallback router still uses a normal Traefik service. If that service is a load balancer with multiple servers, Traefik uses WRR by default.

Example:

```yaml
services:
  npm-service:
    loadBalancer:
      servers:
        - url: "http://tmc-proxy-nginxproxymanager:80"
        - url: "http://172.30.0.3:80"
```

So this debug line is expected:

```text
Service selected by WRR: http://tmc-proxy-nginxproxymanager:80
```

It means the fallback service selected one backend server.

## How this improves Traefik

Before this change, unmatched HTTP or TLS traffic on an entryPoint could only return Traefik's default no-route behavior. That made it hard to put Traefik in front of another proxy like Nginx Proxy Manager while gradually migrating routes.

After this change:

- Traefik can own selected routes directly.
- Unmatched HTTP traffic can be delegated to a secondary proxy.
- Unmatched TLS/SNI traffic can be passed through to a secondary proxy.
- Migration can happen one hostname or path at a time.
- The fallback remains lower priority than explicit routers, so normal Traefik routes still win.

This makes Traefik more useful as a front controller during staged proxy migration.
