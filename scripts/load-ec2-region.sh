#!/usr/bin/env bash
# Resolve the EC2 region from IMDSv2 so AWS CLI commands need no static credentials/config.
if [[ -z "${AWS_REGION:-}" ]]; then
  command -v curl >/dev/null || { echo "curl is required to read EC2 instance metadata." >&2; return 1; }
  token="$(curl --fail --silent --show-error --max-time 5 -X PUT \
    "http://169.254.169.254/latest/api/token" \
    -H "X-aws-ec2-metadata-token-ttl-seconds: 60")"
  AWS_REGION="$(curl --fail --silent --show-error --max-time 5 \
    -H "X-aws-ec2-metadata-token: $token" \
    "http://169.254.169.254/latest/meta-data/placement/region")"
  export AWS_REGION
fi
export AWS_DEFAULT_REGION="$AWS_REGION"
