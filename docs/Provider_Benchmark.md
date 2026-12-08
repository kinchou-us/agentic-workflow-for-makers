# Provider portability and time-savings benchmark

These are two separate hypotheses. A provider comparison holds the case constant and changes the model service. A time-savings comparison holds the acceptance criteria constant and compares a human-led workflow with the bot-assisted workflow on multiple cases.

## Track 1 — Can the same workflow run on two providers?

The PM bot and builder bot still use their existing text-in, text-out protocol. The optional provider driver fills model responses through that protocol. One provider and model are selected for both bots in a benchmark run. Human decisions still stop the workflow until the operator records them.

The driver starts either bot with `--mind in-session`, the existing name for the file-based request and response protocol. That mode has no dependency on Muse. For an API-backed run, the driver reads each request, calls the configured adapter, files the answer, and restarts the bot. During the demo, Muse supplied answers through the same file protocol. Adding another API provider would require implementing its request and response handling in the adapter.

Start with OpenAI, as agreed in P-017 and P-018. Then repeat with Anthropic on a fresh copy. Use exact model IDs available to your API accounts. Load the corresponding API key from a secrets manager or a private, gitignored `.env` file. Keep the value out of shell commands, run artifacts, and Git. The driver sends the model request to your chosen provider. Run it only with evidence and source code that you have permission to send there.

### Prepare a clean run

From the repo root, on Node.js 24:

```sh
export PROVIDER=openai
export MODEL=your-exact-openai-model-id
RUN="$(mktemp -d)"
cp -R src/pipeline-target "$RUN/target"
cp benchmarks/meridian/pre-fix/transform.js "$RUN/target/transform.js"
cp benchmarks/meridian/pre-fix/run-tests.js "$RUN/target/tests/run-tests.js"
node "$RUN/target/run.js"
node "$RUN/target/tests/run-tests.js"
```

The target starts at 47 deals, $2,900,000, and 2.90×. The two overlaid files come from the pre-fix Git revision `33f8511`. The rest of the target and its simulated deal data come from the checkout. The checked-in intake and evidence files define a reproducible **new** Meridian benchmark using the repository's simulation documents. They do not claim to reconstruct the exact private intake and fetch records of earlier runs. The empty collection plan means no mock server is needed.

### Run the PM bot and builder bot

If you use a local `.env` file, put only the relevant `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` assignment in it and add `--env-file=.env` immediately after `node` in each driver command below. If your secrets manager already sets the environment variable, use the commands as shown.

```sh
node scripts/run-with-provider.js --provider "$PROVIDER" --model "$MODEL" -- \
  pm --use-case simulation --run-dir "$RUN/pm" --standard-version "IntentGate Standard v1.3"
```

This benchmark explicitly selects IntentGate Standard v1.3 to match the workflow being compared. The verdict and gate report use the version supplied to the PM bot. Both provider runs use the same frozen evidence and the same Standard label. The changed-evidence restart described in Standard v1.4 is outside this benchmark.

At a human decision or customer confirmation, read the request in the PM run folder and follow the existing decision-file protocol. Review the actual package and any proposed revisions before confirmation. Resume with the same command and provider. A validation failure leaves the operator the existing response and feedback files for review. The driver does not file or infer confirmation. Once the confirmed handoff exists:

```sh
node scripts/run-with-provider.js --provider "$PROVIDER" --model "$MODEL" -- \
  builder --handoff "$RUN/pm/handoff" --target "$RUN/target" --run-dir "$RUN/builder"
```

Repeat from a new temporary folder with `PROVIDER=anthropic` and the exact Claude model ID. Record the checkout commit, frozen evidence checksums, provider, model, final verdict, human decisions, and the builder's test results. Also run the resulting target tests and inspect the confirmed package. Never grade the provider by matching wording or panel scores alone.

Pass criteria:

- PM bot identifies the same core pain point, grounds its must-solve requirements in evidence, selects the expected full gate, and respects the human and customer decisions. Record any requirement or priority difference and have the reviewer judge its materiality.
- Builder bot starts only from a confirmed handoff. It reproduces 47 deals at 2.90×, verifies 88 deals at 3.40× and $3,400,000 after the fix, and passes the target regression tests.

Provider response timings and usage appear as `model-provider-response-filed` events in the existing `run-log.jsonl`. Keep that directory private because the existing run files include prompts, evidence, and raw responses. The times measure model calls and are distinct from human effort and total elapsed time.

## Track 2 — Does the workflow save human time across cases?

Run a matched human-led and bot-assisted comparison for Meridian and at least one unrelated build case selected before testing. Use separate copies of identical starting artifacts, the same acceptance criteria, and the same reviewer checklist within each pair. Ideally use different reviewers for the quality assessment and alternate which workflow runs first between cases to reduce practice effects. Record a stop or escalation as an outcome and do not drop it from the comparison.

For each run record:

| Field | What to record |
|---|---|
| Case and mode | Case ID, human-led or bot-assisted, commit, provider/model if applicable |
| Active PM minutes | Evidence gathering, drafting, review, corrections, and approvals |
| Active engineering minutes | Assessment, implementation, verification, review, and rework |
| Waiting and elapsed minutes | Human confirmation wait, other queue time, and total elapsed time |
| Quality | Blinded acceptance check when practical, unsupported claims, missed requirements, failed tests, and rework severity |
| Outcome | Verified delivery, decline, escalation, or incomplete |

Calculate human time saved per case as baseline active PM and engineering minutes minus bot-assisted active PM and engineering minutes. Keep that comparison alongside the quality result. Report sample size and scope before drawing conclusions. No time-savings result has been measured by this protocol yet.

## Offline checks

Run the provider adapter and driver tests from the repository root:

```sh
node --test src/agents/shared/tests/modelProvider.test.js scripts/run-with-provider.test.js
```

The adapter tests use fake HTTP responses. The driver tests use temporary run files and scripted bot summaries. Run the existing shared, PM bot, and builder bot `run-tests.js` suites for broader regression coverage.
