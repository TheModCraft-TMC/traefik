# Cloudflare Tunnel and Traefik TLS Notes

## Why port 80 works through the tunnel

For normal Cloudflare Tunnel HTTP hostname ingress, the public browser TLS connection terminates at Cloudflare.

The working request path is:

```text
Browser HTTPS -> Cloudflare edge -> cloudflared HTTP -> Traefik web :80
```

In this mode, Traefik receives a plain HTTP request on the `web` entryPoint. The request still has the original `Host` header, so HTTP routers like `Host(...)` and `PathPrefix(...)` work normally.

This is why the HTTP fallback route works with a tunnel origin such as:

```yaml
service: http://traefik:80
```

## Why port 443 can fail through the tunnel

If the tunnel origin is changed to HTTPS, cloudflared creates a new TLS connection to Traefik.

The request path becomes:

```text
Browser HTTPS -> Cloudflare edge -> cloudflared TLS -> Traefik websecure :443
```

That TLS connection is from `cloudflared`, not the original browser. Traefik no longer sees the original browser TLS session. It sees a new origin TLS handshake, and that handshake must be valid for the origin connection.

Common failure reasons:

- cloudflared verifies the origin certificate, but Traefik serves a certificate whose name does not match the origin address.
- cloudflared sends SNI for the origin service name, such as `traefik`, while Traefik has certificates for `*.themodcraft.net`.
- TLS passthrough fallback expects raw client TLS/SNI, but Cloudflare Tunnel public hostname ingress is already proxying the request at the HTTP layer.

## When HTTPS origin can work

HTTPS origin can work if cloudflared is configured so the origin TLS handshake matches Traefik's certificate setup.

Typical options are:

```yaml
originRequest:
  noTLSVerify: true
```

or:

```yaml
originRequest:
  originServerName: traefik.themodcraft.net
```

The exact choice depends on whether the origin certificate should be verified.

## Practical model

Without a tunnel:

```text
Browser TLS -> Traefik :443 -> route by SNI/Host
```

With Cloudflare Tunnel and HTTP origin:

```text
Browser TLS -> Cloudflare -> cloudflared HTTP -> Traefik :80
```

With Cloudflare Tunnel and HTTPS origin:

```text
Browser TLS -> Cloudflare -> cloudflared TLS -> Traefik :443
```

The tunnel terminates public browser TLS at Cloudflare for normal public hostname ingress. Traefik only receives the origin-side request from cloudflared.
