
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { analyzeChangeImpact } from "../../src/analysis/impact.js";
import { collectSourceChangeContext } from "../../src/analysis/git-diff.js";

const execFileAsync = promisify(execFile);

async function createRepository(): Promise<string> {
  const repo = await mkdtemp(join(tmpdir(), "impact-test-"));
  await execFileAsync("git", ["init", repo]);
  await execFileAsync("git", ["-C", repo, "config", "user.name", "Test User"]);
  await execFileAsync("git", [
    "-C", repo, "config", "user.email", "test@example.com"
  ]);
  return repo;
}

async function writeRepositoryFile(
  repo: string,
  path: string,
  contents: string
): Promise<void> {
  const fullPath = join(repo, ...path.split("/"));
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, contents);
}

async function commitAll(repo: string, message: string): Promise<string> {
  await execFileAsync("git", ["-C", repo, "add", "--all"]);
  await execFileAsync("git", ["-C", repo, "commit", "-m", message]);
  const { stdout } = await execFileAsync(
    "git",
    ["-C", repo, "rev-parse", "HEAD"]
  );
  return stdout.trim();
}

test("analyzes changed files, affected files, and affected tests", async () => {
  const repo = await createRepository();

  try {
    await mkdir(join(repo, "src", "services"), { recursive: true });
    await mkdir(join(repo, "tests"), { recursive: true });

    await writeFile(
      join(repo, "src", "services", "PaymentService.ts"),
      "export class PaymentService { pay() { return true; } }\n"
    );

    await writeFile(
      join(repo, "src", "services", "OrderService.ts"),
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );

    await writeFile(
      join(repo, "tests", "payment.test.ts"),
      'import { PaymentService } from "../src/services/PaymentService";\n' +
      "void PaymentService;\n"
    );

    await writeFile(
      join(repo, "tests", "order.test.ts"),
      'import { OrderService } from "../src/services/OrderService";\n' +
      "void OrderService;\n"
    );

    const baseCommit = await commitAll(repo, "Initial commit");

    await writeFile(
      join(repo, "src", "services", "PaymentService.ts"),
      "export class PaymentService { pay() { return false; } }\n"
    );

    const targetCommit = await commitAll(repo, "Change payment behavior");

    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    assert.deepEqual(
      result.diff.files.map(file => file.path),
      ["src/services/PaymentService.ts"]
    );

    assert.deepEqual(result.affectedFiles, [
      "src/services/OrderService.ts",
      "tests/order.test.ts",
      "tests/payment.test.ts"
    ]);

    assert.deepEqual(result.affectedTests, [
      "tests/order.test.ts",
      "tests/payment.test.ts"
    ]);

  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("returns an evidence report and structured explanation", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService { pay() { return true; } }\n"
    );
    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export function checkout() { return new PaymentService().pay(); }\n"
    );
    const baseCommit = await commitAll(repo, "Initial commit");

    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService { pay() { return false; } }\n"
    );
    const targetCommit = await commitAll(repo, "Change payment behavior");

    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    assert.ok(result.evidenceReport);
    assert.ok(result.explanation);

    assert.equal(
      result.evidenceReport.baseCommit,
      baseCommit
    );

    assert.equal(
      result.evidenceReport.targetCommit,
      targetCommit
    );

    assert.ok(result.explanation.summary.message.includes(baseCommit));

    assert.ok(Array.isArray(result.explanation.impact));
    assert.ok(Array.isArray(result.explanation.risk));
    assert.ok(Array.isArray(result.explanation.recommendation));

    const sourceContext = await collectSourceChangeContext(
      repo,
      baseCommit,
      targetCommit,
      result.diff.files,
      result.evidenceReport.affectedFiles.map(file => file.path)
    );
    assert.deepEqual(sourceContext.changes.map(change => ({
      path: change.path,
      status: change.status
    })), [{
      path: "src/PaymentService.ts",
      status: "modified"
    }]);
    assert.match(sourceContext.changes[0].diff, /return false/);
    assert.deepEqual(sourceContext.affectedSources.map(file => file.path), [
      "src/OrderService.ts"
    ]);
    assert.match(
      sourceContext.affectedSources[0].source,
      /new PaymentService\(\)\.pay/
    );
    assert.equal(sourceContext.truncated, false);

  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("omits sensitive paths and redacts common secret values", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(repo, ".env", "API_KEY=old-secret-value\n");
    await writeRepositoryFile(
      repo,
      "src/config.ts",
      'export const GEMINI_API_KEY = "old-code-secret";\n'
    );
    const baseCommit = await commitAll(repo, "Initial commit");

    await writeRepositoryFile(repo, ".env", "API_KEY=new-secret-value\n");
    await writeRepositoryFile(
      repo,
      "src/config.ts",
      'export const GEMINI_API_KEY = "new-code-secret";\n' +
      'export const docs = "ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456";\n'
    );
    const targetCommit = await commitAll(repo, "Change credentials");
    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);
    const sourceContext = await collectSourceChangeContext(
      repo,
      baseCommit,
      targetCommit,
      result.diff.files
    );
    const serializedContext = JSON.stringify(sourceContext);

    assert.deepEqual(sourceContext.changes.map(change => change.path), [
      "src/config.ts"
    ]);
    assert.equal(sourceContext.omittedFiles, 1);
    assert.doesNotMatch(serializedContext, /old-secret-value|new-secret-value/);
    assert.doesNotMatch(serializedContext, /old-code-secret|new-code-secret/);
    assert.doesNotMatch(serializedContext, /ghp_[A-Za-z0-9]+/);
    assert.match(serializedContext, /\[REDACTED\]/);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("bounds source diff context and reports when it was truncated", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(repo, "src/large.ts", "export const value = 1;\n");
    const baseCommit = await commitAll(repo, "Initial commit");

    await writeRepositoryFile(
      repo,
      "src/large.ts",
      `export const value = "${"x".repeat(20 * 1024)}";\n`
    );
    const targetCommit = await commitAll(repo, "Add large source change");
    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);
    const sourceContext = await collectSourceChangeContext(
      repo,
      baseCommit,
      targetCommit,
      result.diff.files
    );

    assert.equal(sourceContext.truncated, true);
    assert.ok(
      Buffer.byteLength(sourceContext.changes[0].diff, "utf8") <= 12 * 1024
    );
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("ignores unrelated checkout state when analyzing requested commits", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService { pay() { return true; } }\n"
    );
    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );
    const baseCommit = await commitAll(repo, "Initial commit");

    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService { pay() { return false; } }\n"
    );
    const targetCommit = await commitAll(repo, "Change payment behavior");

    await execFileAsync("git", ["-C", repo, "checkout", "-b", "unrelated"]);
    await writeRepositoryFile(
      repo,
      "src/CheckoutOnly.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class CheckoutOnly extends PaymentService {}\n"
    );
    await commitAll(repo, "Add unrelated checkout-only importer");

    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);

    assert.deepEqual(result.affectedFiles, ["src/OrderService.ts"]);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("finds former importers when a source file is deleted", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService {}\n"
    );
    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );
    const baseCommit = await commitAll(repo, "Initial commit");

    await rm(join(repo, "src", "PaymentService.ts"));
    const targetCommit = await commitAll(repo, "Delete payment service");

    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);

    assert.deepEqual(result.diff.files, [
      { status: "deleted", path: "src/PaymentService.ts" }
    ]);
    assert.deepEqual(result.affectedFiles, ["src/OrderService.ts"]);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("finds former importers when a source file is renamed", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService {}\n"
    );
    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );
    const baseCommit = await commitAll(repo, "Initial commit");

    await rename(
      join(repo, "src", "PaymentService.ts"),
      join(repo, "src", "BillingService.ts")
    );
    const targetCommit = await commitAll(repo, "Rename payment service");

    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);

    assert.deepEqual(result.diff.files, [
      {
        status: "renamed",
        previousPath: "src/PaymentService.ts",
        path: "src/BillingService.ts"
      },
    ]);
    assert.deepEqual(result.affectedFiles, ["src/OrderService.ts"]);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("includes a directly changed test in affectedTests", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService {}\n"
    );
    await writeRepositoryFile(
      repo,
      "tests/payment.test.ts",
      'import { PaymentService } from "../src/PaymentService";\n' +
      "void PaymentService;\n"
    );
    const baseCommit = await commitAll(repo, "Initial commit");

    await writeRepositoryFile(
      repo,
      "tests/payment.test.ts",
      'import { PaymentService } from "../src/PaymentService";\n' +
      "void PaymentService;\n" +
      "assert.ok(new PaymentService());\n"
    );
    const targetCommit = await commitAll(repo, "Update payment test");

    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);

    assert.deepEqual(result.affectedTests, [
      "tests/payment.test.ts"
    ]);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("detects a newly unresolved import", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService {}\n"
    );

    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );

    const baseCommit = await commitAll(repo, "Initial commit");

    await rm(join(repo, "src", "PaymentService.ts"));

    const targetCommit = await commitAll(
      repo,
      "Delete payment service"
    );

    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    assert.deepEqual(result.newlyUnresolvedImports, [
      {
        importer: "src/OrderService.ts",
        specifier: "./PaymentService",
      },
    ]);

    assert.ok(result.risk.score > 0);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});


test("does not report pre-existing unresolved imports as new", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { MissingService } from "./MissingService";\n' +
      "export class OrderService extends MissingService {}\n"
    );

    const baseCommit = await commitAll(repo, "Initial commit");

    // Change unrelated code without fixing the existing unresolved import.
    await writeRepositoryFile(
      repo,
      "src/CheckoutService.ts",
      "export class CheckoutService {}\n"
    );

    const targetCommit = await commitAll(
      repo,
      "Add checkout service"
    );

    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    assert.deepEqual(result.newlyUnresolvedImports, []);

  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});


test("does not report an existing unresolved import as new when its importer is renamed", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { MissingService } from "./MissingService";\n' +
      "export class OrderService extends MissingService {}\n"
    );

    const baseCommit = await commitAll(repo, "Initial commit");

    // Rename the importer without changing its unresolved import.
    await rename(
      join(repo, "src", "OrderService.ts"),
      join(repo, "src", "PurchaseService.ts")
    );

    const targetCommit = await commitAll(
      repo,
      "Rename order service"
    );

    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    assert.deepEqual(result.newlyUnresolvedImports, []);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});


test("detects a newly unresolved import introduced by a changed file", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService {}\n"
    );

    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );

    const baseCommit = await commitAll(repo, "Initial commit");

    await writeRepositoryFile(
      repo,
      "src/OrderService.ts",
      'import {MissingService} from "./MissingService";\n' +
      "export class OrderService extends MissingService {}\n"
    );

    const targetCommit = await commitAll(
      repo,
      "Introduce unresolved import"
    );

    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    assert.deepEqual(result.newlyUnresolvedImports, [
      {
        importer: "src/OrderService.ts",
        specifier: "./MissingService",
      },
    ]);

    assert.ok(result.risk.score > 0);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("does not count a deleted test toward release risk coverage", async () => {
  const repo = await createRepository();

  try {
    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService { pay() { return true; } }\n",
    );

    await writeRepositoryFile(
      repo,
      "tests/payment.test.ts",
      'import { PaymentService } from "../src/PaymentService";\n' +
      "void PaymentService;\n",
    );

    const baseCommit = await commitAll(repo, "Initial commit");

    // Delete the test while changing the source file.
    await rm(join(repo, "tests", "payment.test.ts"));

    await writeRepositoryFile(
      repo,
      "src/PaymentService.ts",
      "export class PaymentService { pay() { return false; } }\n",
    );

    const targetCommit = await commitAll(repo, "Delete test and change payment behavior");

    const result = await analyzeChangeImpact(repo, baseCommit, targetCommit);

    assert.deepEqual(result.diff.files, [
      { status: "modified", path: "src/PaymentService.ts" },
      { status: "deleted", path: "tests/payment.test.ts" },
    ]);

    // The deleted test must not count as an existing affected test.
    const testCoverageFactor = result.risk.factors.find(
      (factor) => factor.name === "Affected tests",
    );

    assert.ok(testCoverageFactor);
    assert.equal(testCoverageFactor.points, 30);
    assert.match(
      testCoverageFactor.explanation,
      /No affected tests were identified/,
    );
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("preserves dependency paths for directly and transitively affected files", async () => {
  const repo = await createRepository();

  try {
    // Create the initial project structure.
    await writeRepositoryFile(
      repo,
      "src/services/PaymentService.ts",
      "export class PaymentService { pay() { return true; } }\n"
    );

    await writeRepositoryFile(
      repo,
      "src/services/OrderService.ts",
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}\n"
    );

    await writeRepositoryFile(
      repo,
      "src/controllers/CheckoutController.ts",
      'import { OrderService } from "../services/OrderService";\n' +
      "export class CheckoutController extends OrderService {}\n"
    );

    // Save the initial version.
    const baseCommit = await commitAll(repo, "Initial commit");

    // Modify PaymentService.
    await writeRepositoryFile(
      repo,
      "src/services/PaymentService.ts",
      "export class PaymentService { pay() { return false; } }\n"
    );

    // Save the modified version.
    const targetCommit = await commitAll(
      repo,
      "Modify payment behavior"
    );

    // Run the complete impact analysis.
    const result = await analyzeChangeImpact(
      repo,
      baseCommit,
      targetCommit
    );

    // Verify affected files.
    assert.deepEqual(result.affectedFiles, [
      "src/controllers/CheckoutController.ts",
      "src/services/OrderService.ts"
    ]);

    // Verify dependency-path evidence.
    assert.deepEqual(result.affectedFileEvidence, [
      {
        path: "src/controllers/CheckoutController.ts",
        dependencyPaths: [
          {
            changedFile: "src/services/PaymentService.ts",
            path: [
              "src/services/PaymentService.ts",
              "src/services/OrderService.ts",
              "src/controllers/CheckoutController.ts"
            ]
          }
        ]
      },
      {
        path: "src/services/OrderService.ts",
        dependencyPaths: [
          {
            changedFile: "src/services/PaymentService.ts",
            path: [
              "src/services/PaymentService.ts",
              "src/services/OrderService.ts"
            ]
          }
        ]
      }
    ]);

  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

