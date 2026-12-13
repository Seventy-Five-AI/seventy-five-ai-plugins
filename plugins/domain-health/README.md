# domain-health

Read-only health checks for a domain you name: DNS, email authentication, TLS and HTTP
security headers. An MCP server with no dependencies, plus a skill that tells Claude when to
use it and how to report what it finds.

| Tool | What it checks |
| --- | --- |
| `dns_check` | A, AAAA, CNAME and MX records (including a null MX), and the CAA set that applies to the name (closest ancestor, per RFC 8659). Flags dangling CNAMEs: a target that does not exist (NXDOMAIN) or has no address, with a stronger warning when the target is on a hosted service where a left-behind record is a known takeover pattern. |
| `mail_auth_check` | **SPF** (RFC 7208): one record only, valid terms, `+all` and `?all`, terms after `all`, the 10 DNS-lookup limit counted through every include and redirect, the 2 void-lookup limit, `ptr`, more than 10 MX hosts. **DKIM** (RFC 6376, RFC 8301): the key at `<selector>._domainkey` for each selector you give, revoked keys, RSA key size, testing mode. **DMARC** (RFC 7489, noting RFC 9989): the `_dmarc` record (or the organizational domain's), `p`, `sp`, `np`, alignment, `pct`, report addresses, and whether an external report domain publishes the authorization record receivers require. |
| `tls_check` | Handshake on port 443 (or the port you give): trusted or not and why, the chain the server sends (a missing intermediate shows here), days to expiry, whether the certificate covers the host name, key type, negotiated protocol, cipher and ALPN. |
| `http_headers_check` | `GET http://` and `https://` on the host, following up to 5 redirects: redirect to HTTPS, `Strict-Transport-Security` (max-age, includeSubDomains, preload requirements), `Content-Security-Policy` (enforced or report-only, `unsafe-inline`, `unsafe-eval`), `X-Frame-Options` or CSP `frame-ancestors`, `X-Content-Type-Options: nosniff`. |

Each result has the raw data plus a `findings` list sorted `high`, `medium`, `low`, `info`.

## Install

```
/plugin install domain-health@seventy-five-ai
```

Needs Node.js 18 or later on `PATH`. There is nothing to `npm install`. No configuration: DNS
goes through the system resolvers.

## Use

Ask in plain words, for example:

- "Run a domain health check on example.com before we launch."
- "Is our SPF over the 10-lookup limit? Our DKIM selectors are selector1 and selector2."
- "When does the certificate on www.example.com expire, and is the chain complete?"
- "Do we send HSTS and a CSP? Does http redirect to https?"
- "We deleted an old app; check that shop.example.com isn't a dangling CNAME."

## Safety

- Read-only: DNS queries, a TLS handshake that sends no application data, and plain `GET`
  requests whose bodies are discarded. Nothing is written anywhere.
- Takes one hostname per call. URLs, IP addresses, ports in the name and single-label names
  are refused. The skill tells Claude to check only the domains you name and not to
  enumerate subdomains or survey other people's domains.
- Timeouts: DNS 3 s per try (2 tries), TLS and each HTTP request 8 s.
- HTTP requests identify themselves as `domain-health/0.1 (read-only header check)`.

## Limits

- Not covered: DNSSEC, MTA-STS, TLS-RPT, BIMI, DANE, cookie flags and page content.
- TLS reports the negotiated protocol and cipher only, not every one the server accepts.
  Node refuses TLS below 1.2, so a server offering only older protocols shows as a handshake
  error. Use a dedicated TLS scanner for a full list.
- SPF macros (`%{...}`) are counted toward the lookup limit but not expanded.
- DMARC falls back to the organizational domain by taking the last two labels; there is no
  Public Suffix List, so names under suffixes like `co.uk` may look up the wrong parent.
  RFC 9989 (May 2026) replaced that fallback with a DNS tree walk, which is not implemented.
- DKIM selectors cannot be listed from DNS; you have to supply them.
- The hosted-service list for takeover warnings is a short, non-exhaustive suffix list.
- Results reflect what your resolver and network see now, including cached DNS.

## Written against

- [RFC 7208](https://www.rfc-editor.org/rfc/rfc7208) SPF (lookup limits in section 4.6.4)
- [RFC 7489](https://www.rfc-editor.org/rfc/rfc7489) DMARC, and
  [RFC 9989](https://www.rfc-editor.org/rfc/rfc9989) (May 2026), which obsoletes it: the
  checker accepts `np`, `psd` and `t`, and notes that `pct` was removed
- [RFC 6376](https://www.rfc-editor.org/rfc/rfc6376) DKIM and
  [RFC 8301](https://www.rfc-editor.org/rfc/rfc8301) (RSA key sizes)
- [RFC 7505](https://www.rfc-editor.org/rfc/rfc7505) null MX,
  [RFC 8659](https://www.rfc-editor.org/rfc/rfc8659) CAA
- [RFC 6797](https://www.rfc-editor.org/rfc/rfc6797) HSTS and the
  [HSTS preload list requirements](https://hstspreload.org/)

## Test

```
node --test plugins/domain-health/server/checks.test.mjs
```

Runs offline in a few seconds: DNS answers come from an in-memory fake resolver, and TLS and
HTTP run against local servers on 127.0.0.1 with a throwaway certificate generated during the
test (no key material is stored in the repo). Covers input validation, DNS and dangling
CNAMEs, SPF limits and syntax, DKIM, DMARC, TLS trust, expiry and host coverage, header
analysis and an MCP stdio round trip.
