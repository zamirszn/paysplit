/**
 * Validates openapi/openapi.yaml: parses YAML, checks required structure,
 * unique operationIds, and that every local $ref resolves. No network.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Obj = { [key: string]: Json };

const SPEC_PATH = resolve(process.cwd(), "openapi/openapi.yaml");

function fail(messages: string[]): never {
  for (const message of messages) console.error(`openapi:check: ${message}`);
  process.exit(1);
}

function isObject(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function walk(node: Json, visit: (obj: Obj, path: string) => void, path = "#"): void {
  if (Array.isArray(node)) {
    node.forEach((item, index) => walk(item, visit, `${path}/${index}`));
    return;
  }
  if (!isObject(node)) return;
  visit(node, path);
  for (const [key, value] of Object.entries(node)) {
    walk(value, visit, `${path}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`);
  }
}

function resolvePointer(root: Json, ref: string): Json | undefined {
  if (!ref.startsWith("#/")) return undefined;
  let current: Json | undefined = root;
  for (const rawSegment of ref.slice(2).split("/")) {
    const segment = rawSegment.replaceAll("~1", "/").replaceAll("~0", "~");
    if (!isObject(current)) return undefined;
    current = current[segment];
  }
  return current;
}

const errors: string[] = [];

let document: Json;
try {
  document = parse(readFileSync(SPEC_PATH, "utf8")) as Json;
} catch (error) {
  fail([`cannot read/parse ${SPEC_PATH}: ${(error as Error).message}`]);
}

if (!isObject(document)) fail(["document root must be a mapping"]);
const spec = document as Obj;

const openapiVersion = spec.openapi;
if (typeof openapiVersion !== "string" || !/^3\.(1|0)\.\d+$/.test(openapiVersion)) {
  errors.push(`"openapi" must be a 3.0.x or 3.1.x version string, got ${JSON.stringify(openapiVersion)}`);
}
const info = spec.info;
if (!isObject(info)) {
  errors.push('"info" is required');
} else {
  if (typeof info.title !== "string" || info.title.length === 0) errors.push('"info.title" is required');
  if (typeof info.version !== "string" || info.version.length === 0) errors.push('"info.version" is required');
}

const paths = spec.paths;
if (!isObject(paths)) {
  errors.push('"paths" is required and must be an object');
} else {
  const operationIds = new Map<string, string>();
  const httpMethods = new Set(["get", "put", "post", "delete", "options", "head", "patch", "trace"]);
  for (const [pathKey, pathItem] of Object.entries(paths)) {
    if (!pathKey.startsWith("/")) errors.push(`path "${pathKey}" must start with "/"`);
    if (!isObject(pathItem)) {
      errors.push(`path "${pathKey}" must be an object`);
      continue;
    }
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!httpMethods.has(method.toLowerCase())) continue;
      if (!isObject(operation)) {
        errors.push(`${method.toUpperCase()} ${pathKey} must be an object`);
        continue;
      }
      const operationId = operation.operationId;
      if (typeof operationId !== "string" || operationId.length === 0) {
        errors.push(`${method.toUpperCase()} ${pathKey} is missing operationId`);
      } else if (operationIds.has(operationId)) {
        errors.push(`duplicate operationId "${operationId}" (${operationIds.get(operationId)} and ${method.toUpperCase()} ${pathKey})`);
      } else {
        operationIds.set(operationId, `${method.toUpperCase()} ${pathKey}`);
      }
      if (!isObject(operation.responses) || Object.keys(operation.responses).length === 0) {
        errors.push(`${method.toUpperCase()} ${pathKey} must declare at least one response`);
      }
    }
  }
}

if (errors.length > 0) fail(errors);

walk(document, (object) => {
  const ref = object.$ref;
  if (typeof ref === "string" && ref.startsWith("#") && resolvePointer(document, ref) === undefined) {
    errors.push(`unresolved $ref ${ref}`);
  }
});

if (errors.length > 0) fail(errors);

console.log("openapi:check: OK");
