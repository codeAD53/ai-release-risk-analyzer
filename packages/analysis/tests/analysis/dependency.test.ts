import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildDependencyGraph, findAffectedFiles, findAffectedPaths } from "../../src/analysis/dependency.js";

test("builds dependencies and reverse dependents", async() => {
  const repo = await mkdtemp(join(tmpdir(), "dependency-test-"));
  try{
        await mkdir(join(repo,"src"), {recursive: true});
        await mkdir(join(repo, "tests"), {recursive: true});

        await writeFile(join(repo, "src", "PaymentService.ts"),
        "export class PaymentService {}"
        );
        await writeFile(
            join(repo,"src","OrderService.ts"),
            'import {PaymentService} from "./PaymentService"; \n' + 
            "export class OrderService extends PaymentService {}"
        );

        await writeFile(join(repo,"tests", "order.test.ts"),
        'import {OrderService} from "../src/OrderService.ts";\n' +
        "void OrderService;"
    );

    const graph = await buildDependencyGraph(repo);

    assert.deepEqual(
        graph.dependencies["src/OrderService.ts"],["src/PaymentService.ts"]
    );

    assert.deepEqual(
        graph.dependents["src/PaymentService.ts"],["src/OrderService.ts"]
    );

    assert.deepEqual(
        graph.dependents["src/OrderService.ts"],
        ["tests/order.test.ts"]
    );
    } finally {
        await rm(repo, {recursive: true, force: true});
    }
});

test("finds dynamic import and require dependencies in JavaScript", async () => {
    const repo = await mkdtemp(join(tmpdir(), "dependency-dynamic-test-"));

    try {
        await mkdir(join(repo, "src"), { recursive: true });
        await writeFile(
            join(repo, "src", "PaymentService.ts"),
            "export class PaymentService {}"
        );
        await writeFile(
            join(repo, "src", "loader.js"),
            'import("./PaymentService");\nrequire("./PaymentService");'
        );

        const graph = await buildDependencyGraph(repo);

        assert.deepEqual(
            graph.dependencies["src/loader.js"],
            ["src/PaymentService.ts"]
        );
        assert.deepEqual(
            graph.dependents["src/PaymentService.ts"],
            ["src/loader.js"]
        );
    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});

test("finds import-equals and template-literal dependencies", async () => {
    const repo = await mkdtemp(join(tmpdir(), "dependency-syntax-test-"));

    try {
        await mkdir(join(repo, "src"), { recursive: true });
        await writeFile(
            join(repo, "src", "PaymentService.ts"),
            "export class PaymentService {}"
        );
        await writeFile(
            join(repo, "src", "BillingService.ts"),
            "export class BillingService {}"
        );
        await writeFile(
            join(repo, "src", "Logger.ts"),
            "export class Logger {}"
        );
        await writeFile(
            join(repo, "src", "loader.ts"),
            'import PaymentService = require("./PaymentService");\n' +
                "import(`./BillingService`);\n" +
                "require(`./Logger`);\n" +
                "void PaymentService;"
        );

        const graph = await buildDependencyGraph(repo);

        assert.deepEqual(graph.dependencies["src/loader.ts"], [
            "src/PaymentService.ts",
            "src/BillingService.ts",
            "src/Logger.ts"
        ]);
    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});

test("ignores dependency-like text in JavaScript comments and strings", async () => {
    const repo = await mkdtemp(join(tmpdir(), "dependency-literal-test-"));

    try {
        await mkdir(join(repo, "src"), { recursive: true });
        await writeFile(
            join(repo, "src", "PaymentService.ts"),
            "export class PaymentService {}"
        );
        await writeFile(
            join(repo, "src", "loader.js"),
            'require("./PaymentService");\n' +
                '// require("./FakeComment");\n' +
                'const example = \'import("./FakeString")\';'
        );

        const graph = await buildDependencyGraph(repo);
        const graphFiles = Object.values(graph.dependencies).flat();

        assert.deepEqual(
            graph.dependencies["src/loader.js"],
            ["src/PaymentService.ts"]
        );
        assert.ok(!graphFiles.some(file =>
            file.includes("FakeComment") || file.includes("FakeString")
        ));
    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});

test("ignore files inside node_modules", async () => {
    const repo = await mkdtemp(join(tmpdir(), "dependency-ignore-test-"));

    try{
        await mkdir(join(repo, "src"), {recursive: true});
        await mkdir(join(repo,"node_modules","fake-package"),{
            recursive: true
        });
        await writeFile(
            join(repo,"src","App.ts"),
            "export const app = true;"
        );

        await writeFile(join(repo, "node_modules","fake-package","index.ts"),
    "export const fake = true;");

    const graph = await buildDependencyGraph(repo);

    assert.ok(graph.dependencies["src/App.ts"]);
    assert.ok(!Object.keys(graph.dependencies).some(path => path.startsWith("node_modules/")));
    }finally{
        await rm(repo, {recursive: true, force: true});
    }
});

test("finds all transitively affected files", async () => {
    const repo = await mkdtemp(join(tmpdir(), "affected-test-"));
  try {
    await mkdir(join(repo, "src", "services"), { recursive: true });
    await mkdir(join(repo, "tests"), { recursive: true });

    await writeFile(
      join(repo, "src", "services", "PaymentService.ts"),
      "export class PaymentService {}"
    );

    await writeFile(
      join(repo, "src", "services", "OrderService.ts"),
      'import { PaymentService } from "./PaymentService";\n' +
      "export class OrderService extends PaymentService {}"
    );

    await writeFile(
      join(repo, "tests", "order.test.ts"),
      'import { OrderService } from "../src/services/OrderService";\n' +
      "void OrderService;"
    );

    const graph = await buildDependencyGraph(repo);

    const affected = findAffectedFiles(
      graph,
      "src/services/PaymentService.ts"
    );

    assert.deepEqual(affected, [
      "src/services/OrderService.ts",
      "tests/order.test.ts"
    ]);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test("tracks resolved and unresolved local imports", async () => {
    const repo = await mkdtemp(
        join(tmpdir(), "dependency-resolution-test-")
    );
    try{
        await mkdir(join(repo,"src"), {recursive: true});
        await writeFile(join(repo,"src","PaymentService.ts"),
    "export class PaymentService {}");

    await writeFile(join(repo,"src","OrderService.ts"),
'import {PaymentService} from "./PaymentService";\n'+
    'import {calculateTax} from "./missingTax";\n'+
    "void PaymentService;\n"+
    "void calculateTax;");
    const graph = await buildDependencyGraph(repo);
    assert.deepEqual(graph.dependencies["src/OrderService.ts"],["src/PaymentService.ts"]);

    assert.deepEqual(graph.dependents["src/PaymentService.ts"],["src/OrderService.ts"]);

    assert.deepEqual(graph.unresolvedImports, [
        {
            importer: "src/OrderService.ts",
            specifier: "./missingTax",
        },
    ]);
    }

    finally{
        await rm(repo, {recursive: true, force: true});
    }
});


test("resolves .js imports to TypeScript source files", async () => {
    const repo = await mkdtemp(
        join(tmpdir(), "dependency-js-to-ts-test-"),
    );

    try {
        await mkdir(join(repo, "src"), { recursive: true });

        await writeFile(
            join(repo, "src", "PaymentService.ts"),
            "export class PaymentService {}",
        );

        await writeFile(
            join(repo, "src", "OrderService.ts"),
            'import { PaymentService } from "./PaymentService.js";\n' +
                "void PaymentService;",
        );

        const graph = await buildDependencyGraph(repo);

        assert.deepEqual(
            graph.dependencies["src/OrderService.ts"],
            ["src/PaymentService.ts"],
        );

        assert.deepEqual(graph.unresolvedImports, []);
    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});

test("resolves .js imports to TSX source files", async () => {
    const repo = await mkdtemp(
        join(tmpdir(), "dependency-js-to-tsx-test-"),
    );

    try {
        await mkdir(join(repo, "src"), { recursive: true });

        await writeFile(
            join(repo, "src", "Component.tsx"),
            "export const Component = () => null;",
        );

        await writeFile(
            join(repo, "src", "App.tsx"),
            'import { Component } from "./Component.js";\n' +
                "void Component;",
        );

        const graph = await buildDependencyGraph(repo);

        assert.deepEqual(
            graph.dependencies["src/App.tsx"],
            ["src/Component.tsx"],
        );

        assert.deepEqual(graph.unresolvedImports, []);
    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});


test("finds direct and transitive dependency paths", async () => {
    const repo = await mkdtemp(
        join(tmpdir(), "dependency-path-test-")
    );

    try {
        await mkdir(join(repo, "src"), { recursive: true });

        await writeFile(
            join(repo, "src", "PaymentService.ts"),
            "export class PaymentService {}"
        );

        await writeFile(
            join(repo, "src", "OrderService.ts"),
            'import { PaymentService } from "./PaymentService";'
        );

        await writeFile(
            join(repo, "src", "CheckoutController.ts"),
            'import { OrderService } from "./OrderService";'
        );

        const graph = await buildDependencyGraph(repo);

        const paths = findAffectedPaths(
            graph,
            "src/PaymentService.ts"
        );

        assert.deepEqual(paths, [
            {
                changedFile: "src/PaymentService.ts",
                path: [
                    "src/PaymentService.ts",
                    "src/OrderService.ts",
                    "src/CheckoutController.ts"
                ]
            },
            {
                changedFile: "src/PaymentService.ts",
                path: [
                    "src/PaymentService.ts",
                    "src/OrderService.ts"
                ]
            },
        ].sort((a, b) => a.path.at(-1)!.localeCompare(
            b.path.at(-1)!
        )));

    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});

test("handles circular dependencies without infinite traversal", async () => {
    const repo = await mkdtemp(
        join(tmpdir(), "dependency-cycle-test-")
    );

    try {
        await mkdir(join(repo, "src"), { recursive: true });

        await writeFile(
            join(repo, "src", "A.ts"),
            'import "./B";'
        );

        await writeFile(
            join(repo, "src", "B.ts"),
            'import "./A";'
        );

        const graph = await buildDependencyGraph(repo);

        const paths = findAffectedPaths(graph, "src/A.ts");

        assert.deepEqual(paths, [
            {
                changedFile: "src/A.ts",
                path: ["src/A.ts", "src/B.ts"]
            }
        ]);

    } finally {
        await rm(repo, { recursive: true, force: true });
    }
});
