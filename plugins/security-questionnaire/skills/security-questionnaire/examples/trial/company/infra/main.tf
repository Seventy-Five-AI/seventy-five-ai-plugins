# Synthetic Terraform for the security-questionnaire trial. Example Test Co is fictional.

provider "aws" {
  region = "us-east-2"
}

resource "aws_kms_key" "data" {
  description         = "Customer data key"
  enable_key_rotation = true
}

resource "aws_s3_bucket" "customer_files" {
  bucket = "example-test-co-customer-files"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "customer_files" {
  bucket = aws_s3_bucket.customer_files.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.data.arn
    }
  }
}

resource "aws_db_instance" "app" {
  identifier              = "example-test-co-app"
  engine                  = "postgres"
  instance_class          = "db.t4g.medium"
  storage_encrypted       = true
  kms_key_id              = aws_kms_key.data.arn
  backup_retention_period = 35
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.app.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-2016-08"
  certificate_arn   = aws_acm_certificate.app.arn
}
