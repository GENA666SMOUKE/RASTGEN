const test = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { buildGitHubActionInputKeys, getGitHubActionInput, resolveInvocation } = require("../src/index");

test("builds GitHub Action input keys for dashed input names", () => {
  const keys = buildGitHubActionInputKeys("input-file");
  assert.ok(keys.includes("INPUT_INPUT-FILE"));
  assert.ok(keys.includes("INPUT_INPUT_FILE"));
});

test("reads GitHub Action dashed input env names", () => {
  assert.strictEqual(
    getGitHubActionInput("input-file", { "INPUT_INPUT-FILE": "examples/input.txt" }),
    "examples/input.txt"
  );
});

test("reads GitHub Action underscore input env names", () => {
  assert.strictEqual(
    getGitHubActionInput("input-file", { INPUT_INPUT_FILE: "examples/input.txt" }),
    "examples/input.txt"
  );
});

test("CLI arguments take precedence over action inputs", () => {
  const invocation = resolveInvocation(
    ["node", "src/index.js", "risk-check", "cli.txt"],
    { INPUT_MODE: "audit", INPUT_INPUT_FILE: "action.txt" }
  );

  assert.deepStrictEqual(invocation, {
    mode: "risk-check",
    inputFile: "cli.txt"
  });
});

function cli(...args) {
  return spawnSync(process.execPath, ["src/index.js", ...args], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8"
  });
}

test("all commands can write a single JSON report to stdout", () => {
  function report(...args) {
    const result = cli(...args);
    assert.strictEqual(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }

  const audit = report("--json", "audit");
  assert.strictEqual(audit.total, audit.results.length);
  assert.strictEqual(typeof audit.score, "number");

  const issue = report("issue-triage", "--json", "examples/sample-issue.txt");
  assert.ok(issue.label && issue.reason);

  const pr = report("pr-summary", "examples/sample-pr-files.txt", "--json");
  assert.strictEqual(pr.summary.total, pr.files.length);
  assert.ok(Array.isArray(pr.recommendations));

  const changes = report("changelog", "examples/sample-changelog-input.txt", "--json");
  assert.ok(Object.values(changes.groups).some(Array.isArray));

  const risk = report("risk-check", "examples/sample-risk-input.txt", "--json");
  assert.ok(risk.riskLevel && Array.isArray(risk.signals));
});

test("JSON errors leave stdout empty and text stays the default", () => {
  for (const args of [["issue-triage", "--json"], ["--json", "unknown"]]) {
    const result = cli(...args);
    assert.strictEqual(result.status, 1);
    assert.strictEqual(result.stdout, "");
    assert.ok(result.stderr);
  }
  assert.match(cli("audit").stdout, /Maintenance readiness score/);
});
