import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import * as ts from 'typescript';

const esmJavaScriptExtensions = new Set(['', '.cjs', '.js', '.mjs']);
// Node's CommonJS loader executes every file without a registered non-JS handler as JavaScript.
const commonJsNonJavaScriptExtensions = new Set(['.json', '.node']);

type RuntimeSpecifier = {
  readonly kind: 'commonjs' | 'module';
  readonly value: string;
};

type RuntimeModule = {
  readonly path: string;
  readonly loadsAsJavaScript: boolean;
};

const collectRuntimeSpecifiers = (
  filePath: string,
  sourceText: string
): readonly RuntimeSpecifier[] => {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS
  );
  const specifiers: RuntimeSpecifier[] = [];

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push({ kind: 'module', value: node.moduleSpecifier.text });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specifiers.push({
        kind: ts.isIdentifier(node.expression) ? 'commonjs' : 'module',
        value: node.arguments[0].text,
      });
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return specifiers;
};

const toRuntimeModule = (path: string, kind: RuntimeSpecifier['kind']): RuntimeModule => ({
  path,
  loadsAsJavaScript:
    kind === 'commonjs'
      ? !commonJsNonJavaScriptExtensions.has(extname(path))
      : esmJavaScriptExtensions.has(extname(path)),
});

const resolveRuntimeImport = (
  importerPath: string,
  specifier: RuntimeSpecifier
): RuntimeModule | null => {
  if (!specifier.value.startsWith('.')) {
    return null;
  }

  const cleanSpecifier =
    specifier.kind === 'module' ? specifier.value.replace(/[?#].*$/, '') : specifier.value;
  const candidate = resolve(dirname(importerPath), cleanSpecifier);
  const candidates =
    specifier.kind === 'commonjs'
      ? [createRequire(importerPath).resolve(cleanSpecifier)]
      : [candidate];

  for (const path of candidates) {
    if (existsSync(path) && statSync(path).isFile()) {
      return toRuntimeModule(realpathSync(path), specifier.kind);
    }
  }

  throw new Error(
    `Lokaler Runtime-Import kann nicht aufgelöst werden: ${specifier.value} aus ${importerPath}`
  );
};

const isWithinDirectory = (parentDirectory: string, filePath: string): boolean => {
  const relativePath = relative(parentDirectory, filePath);
  return relativePath !== '..' && !relativePath.startsWith(`..${sep}`);
};

const stripKnownOptionalJsxDevReferences = (sourceText: string): string => {
  const regionStartPattern =
    /^\/\/(#region)? [^\r\n]*\/node_modules\/hast-util-to-jsx-runtime\/lib\/index\.js\r?$/mu;
  const regionStartMatch = regionStartPattern.exec(sourceText);
  if (!regionStartMatch) {
    return sourceText;
  }

  // Vite also emits plain module path comments, without a closing region marker.
  const bodyStart = regionStartMatch.index + regionStartMatch[0].length;
  const boundary = sourceText
    .slice(bodyStart)
    .search(
      regionStartMatch[1]
        ? /^\/\/#endregion\b/mu
        : /^\/\/(?:#(?:end)?region\b| (?:\.{1,2}\/|\/|[^\s]+\/|[^\s]+\.[cm]?[jt]sx?\s*$))/mu
    );
  if (regionStartMatch[1] && boundary < 0) return sourceText;
  const regionEndOffset = boundary < 0 ? sourceText.length : bodyStart + boundary;
  const helperRegion = sourceText.slice(regionStartMatch.index, regionEndOffset);
  const knownOptionalReferencePatterns = [
    /^\s*if \(typeof options\.jsxDEV !== "function"\) throw new TypeError\("Expected `jsxDEV` in options when `development: true`"\);\s*$/u,
    /^\s*create = developmentCreate\(filePath, options\.jsxDEV\);\s*$/u,
    /^\s*\* @param \{JsxDev\} jsxDEV\s*$/u,
    /^\s*function developmentCreate\(filePath, jsxDEV\) \{\s*$/u,
    /^\s*return jsxDEV\(type, props, key, isStaticChildren, \{\s*$/u,
  ];
  const guardedHelperRegion = helperRegion
    .split(/\r?\n/u)
    .map((line) =>
      line.includes('jsxDEV') &&
      knownOptionalReferencePatterns.some((pattern) => pattern.test(line))
        ? line.replaceAll('jsxDEV', 'jsxOptionalDevelopmentHelper')
        : line
    )
    .join('\n');

  return `${sourceText.slice(0, regionStartMatch.index)}${guardedHelperRegion}${sourceText.slice(
    regionEndOffset
  )}`;
};

const stripKnownTypeScriptCompilerReferences = (sourceText: string): string =>
  sourceText
    .replace(
      /^(\s*return base \? `\$\{base\}\/\$\{options\.jsx === 5 \? ")jsx-dev-runtime(" : "jsx-runtime"\}` : void 0;)$/gmu,
      '$1jsxOptionalCompilerRuntime$2'
    )
    .replace(
      /^(\s*return compilerOptions\.jsx === 5 \? ")jsxDEV(" : isStaticChildren \? "jsxs" : "jsx";)$/gmu,
      '$1jsxOptionalCompilerFactory$2'
    );

export const checkProductionJsxRuntime = (appDirectoryInput: string): readonly string[] => {
  const appDirectory = resolve(appDirectoryInput);
  const serverDirectory = realpathSync(resolve(appDirectory, '.output/server'));
  const serverEntryPath = resolve(serverDirectory, 'index.mjs');
  const otelPreloadServerPath = resolve(serverDirectory, 'chunks/_/server.mjs');
  const recoveryServerPath = resolve(serverDirectory, 'chunks/build/server.mjs');

  if (!existsSync(serverEntryPath)) {
    throw new Error(`Finaler Server-Entry fehlt: ${serverEntryPath}`);
  }

  const pendingModules = [toRuntimeModule(serverEntryPath, 'module')];
  for (const optionalRuntimeRoot of [otelPreloadServerPath, recoveryServerPath]) {
    if (existsSync(optionalRuntimeRoot)) {
      pendingModules.push(toRuntimeModule(optionalRuntimeRoot, 'module'));
    }
  }
  const reachablePaths = new Set<string>();
  const scannedPaths = new Set<string>();

  while (pendingModules.length > 0) {
    const runtimeModule = pendingModules.pop();
    if (!runtimeModule || scannedPaths.has(runtimeModule.path)) {
      continue;
    }
    const filePath = runtimeModule.path;
    if (!isWithinDirectory(serverDirectory, filePath)) {
      throw new Error(`Runtime-Import verlässt das Server-Artefakt: ${filePath}`);
    }

    reachablePaths.add(filePath);
    if (!runtimeModule.loadsAsJavaScript) {
      continue;
    }
    scannedPaths.add(filePath);

    const sourceText = readFileSync(filePath, 'utf8');
    const guardedSourceText = stripKnownTypeScriptCompilerReferences(
      stripKnownOptionalJsxDevReferences(sourceText)
    );
    if (guardedSourceText.includes('jsx-dev-runtime')) {
      throw new Error(`Erreichbarer Server-Output enthält React Development-JSX: ${filePath}`);
    }
    if (guardedSourceText.includes('jsxDEV')) {
      throw new Error(`Erreichbarer Server-Output enthält React Development-JSX: ${filePath}`);
    }

    for (const specifier of collectRuntimeSpecifiers(filePath, sourceText)) {
      const importedModule = resolveRuntimeImport(filePath, specifier);
      if (importedModule && !scannedPaths.has(importedModule.path)) {
        pendingModules.push(importedModule);
      }
    }
  }

  return [...reachablePaths].sort();
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const reachablePaths = checkProductionJsxRuntime(process.argv[2] ?? 'apps/sva-studio-react');
    process.stdout.write(
      `Production-JSX-Runtime-Guard geprüft: ${reachablePaths.length} erreichbare Dateien.\n`
    );
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
