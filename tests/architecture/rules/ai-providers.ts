/** AI providers are reached only through the integrations module's provider clients. */
import ts from "typescript";

import { lineOf, parse, type Source, type Violation, walk } from "../lib/source";

const PROVIDERS_DIR = "src/backend/modules/integrations/ai/infrastructure/providers/";
const PROVIDER_HOSTS = ["api.openai.com", "api.anthropic.com", "generativelanguage.googleapis.com", "api.groq.com"];
const PROVIDER_SDKS = [/^openai(\/|$)/, /^@anthropic-ai\//, /^@google\/genai(\/|$)/, /^@google\/generative-ai(\/|$)/, /^groq-sdk(\/|$)/];
const DECRYPT_ALLOWED = (path: string) =>
    path.startsWith("src/backend/shared/crypto/") || path === "src/backend/modules/integrations/composition.ts";

export function checkAiProviders(sources: Source[]): Violation[] {
    const violations: Violation[] = [];
    for (const source of sources) {
        if (source.path.startsWith(PROVIDERS_DIR)) continue;
        const file = parse(source);
        const flag = (node: ts.Node, message: string) =>
            violations.push({ file: source.path, line: lineOf(file, node), message });

        walk(file, (node) => {
            if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) &&
                PROVIDER_SDKS.some((sdk) => sdk.test((node.moduleSpecifier as ts.StringLiteral).text))) {
                flag(node, `imports a provider SDK (${node.moduleSpecifier.text}): only ${PROVIDERS_DIR} may`);
                return;
            }
            if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
                const host = PROVIDER_HOSTS.find((h) => node.text.includes(h));
                if (host && !(node.parent && ts.isImportDeclaration(node.parent))) flag(node, `names a provider's URL (${host})`);
            }
            if (ts.isIdentifier(node) && node.text === "decryptSecret" && !DECRYPT_ALLOWED(source.path)) {
                flag(node, "uses decryptSecret: keys are decrypted in one place (integrations composition → CreateAiClientForUserUseCase)");
            }
        });
    }
    return violations;
}
