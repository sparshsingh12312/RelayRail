# RelayTrain — common tasks. Needs pnpm (corepack), Node 22, AWS CLI v2 with profile `fogmode`.
SHELL := /bin/bash
PROFILE ?= fogmode
REGION  ?= ap-southeast-2
export AWS_PROFILE := $(PROFILE)
export AWS_REGION  := $(REGION)
OUTPUTS := infra/outputs.json
ZIP := /tmp/fogmode-web.zip
out = $(shell jq -r '.FogMode.$(1)' $(OUTPUTS))

.PHONY: install dev test lint typecheck build deploy deploy-web destroy fog e2e

install:
	pnpm install

dev: apps/web/.env.local
	pnpm --filter @fogmode/web dev

test:
	pnpm test

lint:
	pnpm lint

typecheck:
	pnpm typecheck

build:
	pnpm build

## Deploy the AWS stack (DynamoDB, Lambda, API Gateway, Scheduler, SNS, CloudWatch, Amplify app)
deploy:
	cd infra && pnpm exec cdk deploy --profile $(PROFILE) --require-approval never --outputs-file outputs.json
	$(MAKE) apps/web/.env.local
	aws lambda invoke --function-name $(call out,FogFetcherName) /dev/null >/dev/null && echo "fog data refreshed"

apps/web/.env.local: $(OUTPUTS)
	echo "VITE_API_URL=$(call out,ApiUrl)" > $@

## Build the web app and publish it to Amplify Hosting as a manual zip deployment
deploy-web: apps/web/.env.local
	pnpm --filter @fogmode/web build
	cd apps/web/dist && zip -qr -FS $(ZIP) .
	@set -euo pipefail; \
	APP=$(call out,AmplifyAppId); \
	read -r JOB URL < <(aws amplify create-deployment --app-id $$APP --branch-name main --query '[jobId,zipUploadUrl]' --output text); \
	curl -sf -X PUT -T $(ZIP) "$$URL" -H 'Content-Type: application/zip'; \
	aws amplify start-deployment --app-id $$APP --branch-name main --job-id $$JOB >/dev/null; \
	for i in $$(seq 1 60); do \
	  S=$$(aws amplify get-job --app-id $$APP --branch-name main --job-id $$JOB --query 'job.summary.status' --output text); \
	  echo "deployment $$JOB: $$S"; [[ $$S == SUCCEED ]] && break; [[ $$S == FAILED ]] && exit 1; sleep 3; \
	done; \
	echo "Live: $(call out,WebUrl)"

fog:
	aws lambda invoke --function-name $(call out,FogFetcherName) /dev/stdout

e2e:
	pnpm --filter @fogmode/e2e test

## Tear everything down. Documented for after judging: do NOT run during the event.
destroy:
	cd infra && pnpm exec cdk destroy --profile $(PROFILE)
