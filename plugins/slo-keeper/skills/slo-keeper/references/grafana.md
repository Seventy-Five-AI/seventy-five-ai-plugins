# Grafana

Three ways, depending on what the user runs.

1. **Grafana SLO (Grafana Cloud).** Define the SLI as a ratio query (success metric / total
   metric from Prometheus counters, or an advanced query written as `numerator / denominator`).
   It creates fast-burn and slow-burn alert rules for the SLO itself. Record the SLO, target,
   window and which alert rules it created; do not hand-write duplicates.
   Docs: https://grafana.com/docs/grafana-cloud/alerting-and-irm/slo/
2. **Data-source-managed rules (Mimir, Loki, Prometheus ruler).** Use the Prometheus rule file
   from `prometheus.md` unchanged: upload it with `mimirtool rules load` or the ruler API, or
   through the Grafana UI as a data-source-managed rule. Test with promtool first.
3. **Grafana-managed alert rules.** One rule per alert. Query A = the full PromQL alert
   expression from `prometheus.md` (both pairs, thresholds inline) against the Prometheus data
   source; condition = A is above 0 (the expression only returns series while firing); set
   "pending period" to 0 because the short window already filters blips; labels
   `severity=page|ticket`, annotations `summary`, `description`, `runbook_url`. Keep the recording
   rules in the Prometheus/Mimir ruler so Grafana is not computing 3 d rates on every
   evaluation. Export the rule as provisioning YAML from the Grafana UI (Alerting > Export)
   and commit that, rather than hand-writing the provisioning schema.

Notification policies: route `severity=page` to the on-call contact point and
`severity=ticket` to a ticketing contact point; mute the ticket while the page fires for the
same SLO.
