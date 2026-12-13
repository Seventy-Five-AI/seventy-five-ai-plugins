---
name: domain-health
description: Use when the user wants a domain checked - DNS records, a dangling or takeover-prone CNAME, CAA, email authentication (SPF, DKIM, DMARC, "why is our mail going to spam", "are we spoofable"), the TLS certificate (expiry, chain, wrong host name) or HTTP security headers (HSTS, CSP, X-Frame-Options, HTTPS redirect). For example "check example.com before launch", "is our SPF over the lookup limit", "when does the certificate on www.example.com expire", "do we send HSTS". Drives the domain-health MCP tools, read-only, on domains the user names.
---

# Domain health

The `domain-health` MCP server in this plugin has four read-only tools. Run them instead of
guessing from memory, and base every statement on what they return.

| Tool | Use it for |
| --- | --- |
| `dns_check` | A, AAAA, CNAME, MX, the CAA set that applies, dangling CNAMEs. |
| `mail_auth_check` | SPF syntax and lookup count, DKIM keys for the selectors you pass, DMARC policy and report addresses. |
| `tls_check` | Trust, chain, days to expiry, whether the certificate covers the host, protocol and cipher. Optional `port`. |
| `http_headers_check` | HTTP to HTTPS redirect, HSTS, CSP, framing protection, `X-Content-Type-Options`. |

## Rules

1. **Only domains the user names.** Check the hostnames the user gives, and the obvious
   companions of a full review (the apex and `www`). Do not enumerate subdomains, brute-force
   names, or sweep lists of other people's domains. If the user asks to check a domain they do
   not appear to own or run, ask what it is for first; a public-facing check is fine, an attack
   survey is not.
2. **Read-only.** The tools only query DNS, complete a TLS handshake and send plain `GET`
   requests (headers read, body discarded). Never suggest a fix as already applied: you
   cannot change DNS or servers from here.
3. **DKIM needs selectors.** DNS cannot list them. Ask the user for the `s=` value from a
   `DKIM-Signature` header in a message they sent, or for their mail provider's documented
   selectors, and pass them in `dkimSelectors`.
4. **Results come from the network as it is now.** DNS answers can be cached or differ by
   resolver; a change the user just made may not show yet. Say so when it matters.

## Working pattern

- **Full review:** run all four tools on the apex (in parallel), plus `tls_check` and
  `http_headers_check` on `www.` if the site lives there. Then report:
  1. a short table: check, result, severity;
  2. the `high` findings first, each with the exact record or header to change, written for
     the user's domain (for example
     `_dmarc.example.com TXT "v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com"`);
  3. `medium` and `low` findings grouped, `info` only if it helps.
- **Mail delivery questions:** `mail_auth_check` with the selectors, then `dns_check` for MX.
  For SPF over the limit, list which includes cost how many lookups (see `spf.tree`) and
  suggest dropping unused senders before flattening into ip4/ip6 ranges, which goes stale
  when providers change addresses.
- **Moving DMARC to enforcement:** only recommend `p=quarantine` or `p=reject` once
  aggregate reports show every legitimate sender passing SPF or DKIM aligned. If there is no
  `rua`, the first step is adding one.
- **Dangling CNAME:** a `high` finding means anyone may be able to claim the target and serve
  content on the user's name. Tell them to delete the record, or re-create the resource at
  the provider, today.

## What the tools do not cover

Say so when the user's question depends on these:
- DNSSEC validation, MTA-STS, TLS-RPT, BIMI and DANE records.
- Every protocol and cipher the server accepts (only the negotiated one is reported; Node
  refuses TLS below 1.2, so a server offering only old protocols shows as a handshake error).
  Recommend a dedicated TLS scanner for a full protocol list.
- SPF macros are counted but not expanded; DMARC fallback to the organizational domain uses
  the last two labels, not the Public Suffix List or the RFC 9989 tree walk.
- Content checks beyond headers (mixed content, cookies' `Secure` and `HttpOnly` flags).
