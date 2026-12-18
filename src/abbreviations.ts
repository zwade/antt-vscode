// `\name` → symbol. Names follow Lean's input method where it has one.
export const ABBREVIATIONS: Record<string, string> = {
  // arrows
  to: "→", r: "→", "->": "→", l: "λ", fun: "λ", mapsto: "↦", "|->": "↦",
  iff: "↔", "<->": "↔", lr: "↔", "<-": "←", gets: "←", left: "←", "=>": "⇒", "<=>": "⇔",
  // relations
  le: "≤", "<=": "≤", ge: "≥", ">=": "≥", "==": "≡", equiv: "≡", nequiv: "≢", "==n": "≢",
  ne: "≠", "!=": "≠", "~=": "≃", simeq: "≃", approx: "≈", "~~": "≈", mid: "∣", "|": "∣",
  in: "∈", notin: "∉", sub: "⊂", subeq: "⊆", sup: "⊃", supeq: "⊇", "|-": "⊢", vdash: "⊢", "|=": "⊨",
  // operators
  x: "×", times: "×", ".": "∙", cdot: "·", bullet: "∙", "::": "∷", "||": "∥", o: "◌",
  circ: "∘", comp: "∘", uplus: "⊎", oplus: "⊕", otimes: "⊗", "+-": "±", pm: "±",
  not: "¬", neg: "¬", and: "∧", or: "∨", cap: "∩", cup: "∪", inter: "∩", union: "∪",
  all: "∀", forall: "∀", ex: "∃", exists: "∃", Pi: "Π", Sigma: "Σ", sum: "∑", prod: "∏",
  cong: "≅", sqcup: "⊔", ominus: "⊖", sqrt: "√", int: "∫", prec: "≺", tr: "▸", up: "↑", "...": "…",
  "^D": "ᴰ", "^M": "ᴹ", "^L": "ᴸ", "^n": "ⁿ", "_n": "ₙ", "_r": "ᵣ", "^b": "ᵇ", "^p": "ᵖ",
  McG: "𝓖", McF: "𝓕", McR: "𝓡", McM: "𝓜", McA: "𝓐", McC: "𝓒", McS: "𝓢", McH: "𝓗", McU: "𝒰",
  qed: "∎", top: "⊤", bot: "⊥", empty: "∅", inf: "∞", "-1": "⁻¹", inv: "⁻¹", "^-": "⁻",
  // brackets
  "{{": "⦃", "}}": "⦄", "<": "⟨", ">": "⟩", "[[": "⟦", "]]": "⟧", "<<": "«", ">>": "»",
  // letterlike
  N: "ℕ", Z: "ℤ", Q: "ℚ", R: "ℝ", C: "ℂ", I: "𝕀", b0: "𝟘", b1: "𝟙", b2: "𝟚",
  ell: "ℓ", "-": "─", "=": "═", "--": "—",
  // Greek
  a: "α", alpha: "α", b: "β", beta: "β", g: "γ", gamma: "γ", d: "δ", delta: "δ",
  e: "ε", epsilon: "ε", z: "ζ", zeta: "ζ", eta: "η", th: "θ", theta: "θ", io: "ι", iota: "ι",
  k: "κ", kappa: "κ", lambda: "λ", m: "μ", mu: "μ", n: "ν", nu: "ν", xi: "ξ",
  p: "π", pi: "π", rho: "ρ", s: "σ", sigma: "σ", t: "τ", tau: "τ", u: "υ", upsilon: "υ",
  f: "φ", phi: "φ", ch: "χ", chi: "χ", ps: "ψ", psi: "ψ", w: "ω", omega: "ω",
  G: "Γ", Gamma: "Γ", D: "Δ", Delta: "Δ", Th: "Θ", Theta: "Θ", L: "Λ", Lambda: "Λ",
  Xi: "Ξ", Phi: "Φ", Psi: "Ψ", W: "Ω", Omega: "Ω",
};

// sub- and superscript digits: \0 \_0 ₀, \^0 ⁰
for (let i = 0; i <= 9; i++) {
  ABBREVIATIONS[String(i)] = String.fromCodePoint(0x2080 + i);
  ABBREVIATIONS["_" + i] = String.fromCodePoint(0x2080 + i);
  ABBREVIATIONS["^" + i] = "⁰¹²³⁴⁵⁶⁷⁸⁹"[i];
}
