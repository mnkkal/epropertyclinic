/**
 * Registers the test-only `@/*` resolver. Used as `node --import
 * ./scripts/register-alias.mjs --test …`. Not part of any build.
 */
import { register } from "node:module";

register("./alias-hooks.mjs", import.meta.url);
