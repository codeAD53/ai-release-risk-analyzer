import { AIInsightResult } from "../index.js";

/**
 * Grounding check for AI insight text.
 * Evidence-reference validation only proves that an insight cites known evidnece It says nothing about what the message itself claims. It adds a cheap, deterministic check: concrete tokens (name, code identifiers numbers), must exist in the material the model was actually given. A token that appears nowhere in that material cannot be supported by it, so the insight is rejected.
 * 
 * Limitation: This catches invented name and invented numbers. It cannot catch a wrong conclusion b
 */