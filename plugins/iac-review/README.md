# iac-review

A read-only review agent that checks one infrastructure-as-code change for security and
reliability defects, and returns ranked findings with `file:line` and a fix.

It reviews a branch against its base, a commit range, staged or unstaged edits, or a PR diff
(`gh pr diff`), in Terraform/OpenTofu, AWS CDK (TypeScript or Python), CloudFormation/SAM, Pulumi,
and Kubernetes manifests or Helm charts. If you give it `terraform plan` output (text or
`terraform show -json`), `cdk diff` output, a CloudFormation change set or a `pulumi preview`, it
reads that first, because a replaced database outranks everything else. It learns the repo's own
modules, constructs, tagging and environment split before judging, then checks:

| Category | Examples |
| --- | --- |
| Public storage | S3 public access block missing or off, `Principal: "*"`, `publicReadAccess`, GCS `allUsers`, Azure nested items public |
| Open ingress | `0.0.0.0/0` / `::/0` on SSH, RDP, database or all ports; public databases; `Peer.anyIpv4()` |
| Unencrypted storage or transport | RDS/EBS/EFS/queues without encryption, buckets without the KMS key the repo requires, no TLS enforcement |
| Wildcard IAM | `Action: "*"` on `Resource: "*"`, `iam:PassRole` on `*`, open trust policies, `cluster-admin` for apps |
| Deletion protection and retain policy | no `deletion_protection`, `skip_final_snapshot`, missing `DeletionPolicy`, CDK `DESTROY`, Pulumi without `protect` |
| Backups and PITR | `backup_retention_period` 0, DynamoDB without PITR, no versioning on primary-data buckets |
| Stateful replacement | plan `-/+` / `# forces replacement`, `cdk diff` "requires replacement", renamed construct IDs, no `moved` block |
| Single-AZ data stores | prod RDS without Multi-AZ, one-instance Aurora, one-AZ subnets, single-replica stateful sets |
| Missing tags | required tags absent with no `default_tags` / `Tags.of` covering them |
| Privileged pods | `privileged`, host namespaces, `hostPath`, extra capabilities, root, no seccomp |
| No resource limits | no requests or memory limit and no `LimitRange`; no probes on new Deployments |

Findings are ranked Critical, High, Medium, Low, each with why it matters and the smallest fix in
the same language as the code. The report also lists the categories that came back clean and
anything it could not assess.

## It does not replace a scanner

This is a model reading a diff, not a policy engine. Keep [checkov](https://www.checkov.io/),
[Trivy](https://trivy.dev/) (which now carries tfsec's checks), [cfn-nag](https://github.com/stelligent/cfn_nag)
or [kube-linter](https://docs.kubelinter.io/) in CI. What this agent adds is context a rule
cannot see: whether a plan replaces your production database, whether a bucket is meant to be a
public website, whether the repo's own module would have done it safely, and whether this is
dev or prod.

## Install

```
/plugin install iac-review@seventy-five-ai
```

## Use

Ask for it in your own words, for example:

- "Review my Terraform branch for security problems."
- "Run iac-review on my branch."
- "Here is `plan.txt` from `terraform plan`. Is it safe to apply?"
- "Check the CDK stack change and this `cdk diff` output before I deploy."

Claude can also call it on its own after changing infrastructure code and before opening a PR.
Findings give paths relative to the repository root.

## Config

None. Its tools are Read, Grep, Glob and Bash, and it is told to run only read-only `git` and
`gh` commands. It never runs `plan` against real state, `apply`, `deploy`, `pulumi up` or
`kubectl apply`; produce the plan yourself and hand it the output. Project rules in `CLAUDE.md`,
`AGENTS.md` or `SECURITY.md` outrank its defaults.

## Written against

Provider defaults were checked on 2026-12-13 against:

- Terraform AWS provider docs: [`aws_db_instance`](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/db_instance)
  (`storage_encrypted` default false, `backup_retention_period` default 0, `deletion_protection` default false),
  [`aws_dynamodb_table`](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/dynamodb_table)
  (PITR and deletion protection default false); Terraform [plan output](https://developer.hashicorp.com/terraform/cli/commands/plan).
- AWS CDK v2.279.0 API reference: [`DatabaseInstanceProps`](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_rds.DatabaseInstanceProps.html)
  (`removalPolicy` SNAPSHOT, `multiAz` false, `storageEncrypted` false unless a key is given, `backupRetention` 1 day),
  [`BucketProps`](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_s3.BucketProps.html),
  [`TableProps`](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_dynamodb.TableProps.html)
  (RETAIN, PITR off); [`cdk diff`](https://docs.aws.amazon.com/cdk/v2/guide/ref-cli-cmd-diff.html).
- CloudFormation [`DeletionPolicy`](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-attribute-deletionpolicy.html)
  (Delete by default; Snapshot for RDS clusters and non-cluster instances).
- [S3 default encryption](https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-bucket-encryption.html)
  (SSE-S3 on all new objects since 2023-01-05, so a bucket with no encryption block is not a finding on its own).
- Terraform AzureRM [`azurerm_storage_account`](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs/resources/storage_account).
- Kubernetes [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/).

Defaults change between provider and library versions; the agent says when it could not pin the
version in use.

## Limits

- It reviews the diff and the code it can reach. Remote modules, controls in SCPs, org policies,
  admission controllers or another repo are reported as "not reviewed" or with lower confidence.
- Without a plan it can only infer replacements from source changes it knows force them; give it
  the plan when data is at stake.
- Expect some misses and some false positives. It does not edit code, run tests, or comment on PRs.
- It is an engineering review, not a compliance assessment.
