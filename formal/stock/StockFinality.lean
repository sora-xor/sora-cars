import Std

/-!
Conditional safety of the additional execution quorum used by the Iroha
Stock wallet. This is a model of authenticated votes, not the BLS protocol,
the cryptographic implementation or the native verifier.
-/
namespace StockFinality

variable {Key Digest Execution : Type}

/-- Count distinct supporting keys by walking the pinned, duplicate-free roster.
    Repeating a signature cannot add support. -/
def weight (keys : List Key) (supports : Key → Bool) : Nat :=
  (keys.filter supports).length

/-- If every shared voter is faulty, each honest member counts at most once. -/
private theorem doubleCount (keys : List Key) (a b bad : Key → Bool)
    (shared : ∀ k ∈ keys, a k = true → b k = true → bad k = true) :
    weight keys a + weight keys b ≤ keys.length + weight keys bad := by
  induction keys with
  | nil => simp [weight]
  | cons k rest ih =>
    have head := shared k (by simp)
    have tail := ih (fun i hi => shared i (by simp [hi]))
    unfold weight at *
    cases ha : a k <;> cases hb : b k <;> cases hf : bad k <;>
      simp [ha, hb, hf] at head ⊢ <;> omega

def faults (n : Nat) : Nat := (n - 1) / 3

/-- Two independently collected quorums from one roster share an honest key. -/
theorem honestIntersection (keys : List Key) (a b bad : Key → Bool)
    (nonempty : 0 < keys.length)
    (bounded : weight keys bad ≤ faults keys.length)
    (left : keys.length - faults keys.length ≤ weight keys a)
    (right : keys.length - faults keys.length ≤ weight keys b) :
    ∃ k ∈ keys, a k = true ∧ b k = true ∧ bad k = false := by
  apply Classical.byContradiction
  intro h
  have both := doubleCount keys a b bad (by
    intro k hk ka kb
    cases hb : bad k with
    | true => rfl
    | false => exact False.elim (h ⟨k, hk, ka, kb, hb⟩))
  unfold faults at *
  omega

structure Tip (Key Digest : Type) where
  height : Nat
  lineage : Digest
  roster : List Key

/-- Execution includes the original block and result. The signed decision also
    selects the complete ordered successor assignment on an epoch boundary. -/
structure Decision (Key Execution : Type) where
  execution : Execution
  nextKeys : Option (List Key)

/-- Signatures are counted over the observed votes, even if a proof carries
    only one exact quorum. The native check is deliberately opaque. -/
structure Rule (Key Digest Execution : Type) where
  digest : Tip Key Digest → Decision Key Execution → Digest
  signed : Key → Digest → Bool
  faulty : Tip Key Digest → Key → Bool
  native : Tip Key Digest → Decision Key Execution → Prop
  observed : Tip Key Digest → Decision Key Execution → Prop

variable (r : Rule Key Digest Execution)

/-- Only the observed run must be collision-free. Binding applies to the
    execution and handoff, never the quorum subset or signature randomness. -/
structure Safety : Prop where
  binding : ∀ s a b, r.observed s a → r.observed s b → r.digest s a = r.digest s b → a = b
  bounded : ∀ s a, r.observed s a → weight s.roster (r.faulty s) ≤ faults s.roster.length
  singleIntent : ∀ s k, k ∈ s.roster → r.faulty s k = false → ∀ a b,
    r.observed s a → r.observed s b →
    r.signed k (r.digest s a) = true → r.signed k (r.digest s b) = true →
    r.digest s a = r.digest s b

def certified (s : Tip Key Digest) (d : Decision Key Execution) : Prop :=
  r.observed s d ∧ r.native s d ∧ s.roster.Nodup ∧ 0 < s.roster.length ∧
  s.roster.length - faults s.roster.length ≤
    weight s.roster (fun k => r.signed k (r.digest s d))

theorem uniqueDecision (safe : Safety r) (s : Tip Key Digest) (a b : Decision Key Execution)
    (left : certified r s a) (right : certified r s b) : a = b := by
  obtain ⟨seenA, _, _, nonempty, votesA⟩ := left
  obtain ⟨seenB, _, _, _, votesB⟩ := right
  obtain ⟨k, member, ka, kb, honest⟩ := honestIntersection s.roster _ _ _
    nonempty (safe.bounded s a seenA) votesA votesB
  exact safe.binding s a b seenA seenB
    (safe.singleIntent s k member honest a b seenA seenB ka kb)

def advance (s : Tip Key Digest) (d : Decision Key Execution) : Tip Key Digest :=
  ⟨s.height + 1, r.digest s d, d.nextKeys.getD s.roster⟩

def verified (s : Tip Key Digest) : List (Decision Key Execution) → Prop
  | [] => True
  | d :: ds => certified r s d ∧ verified (advance r s d) ds

/-- From the same pinned genesis, verified histories agree for their entire
    common length, even if successive committees have no keys in common. -/
theorem commonPrefix (safe : Safety r) (s : Tip Key Digest)
    (xs ys : List (Decision Key Execution))
    (left : verified r s xs) (right : verified r s ys) :
    xs <+: ys ∨ ys <+: xs := by
  induction xs generalizing ys s with
  | nil => exact Or.inl ⟨ys, rfl⟩
  | cons a xs ih =>
    cases ys with
    | nil => exact Or.inr ⟨a :: xs, rfl⟩
    | cons b ys =>
      simp only [verified] at left right
      have eq := uniqueDecision r safe s a b left.1 right.1
      subst b
      rcases ih (advance r s a) ys left.2 right.2 with ⟨tail, h⟩ | ⟨tail, h⟩
      · exact Or.inl ⟨tail, by simp [h]⟩
      · exact Or.inr ⟨tail, by simp [h]⟩

/-- A non-regressing read from the same genesis can only extend the first one. -/
theorem extendsPrior (safe : Safety r) (s : Tip Key Digest)
    (xs ys : List (Decision Key Execution))
    (left : verified r s xs) (right : verified r s ys)
    (notEarlier : xs.length ≤ ys.length) : xs <+: ys := by
  rcases commonPrefix r safe s xs ys left right with result | ⟨tail, h⟩
  · exact result
  · subst xs
    cases tail with
    | nil => exact ⟨[], by simp⟩
    | cons k ks => simp at notEarlier; omega

/-- Two votes out of four can be disjoint, even with no faulty signers. -/
theorem twoOfFourInsufficient :
    ∃ a b : Nat → Bool, weight [0,1,2,3] a = 2 ∧ weight [0,1,2,3] b = 2 ∧
      ¬∃ k, a k = true ∧ b k = true := by
  refine ⟨fun k => decide (k < 2), fun k => decide (2 ≤ k), by decide, by decide, ?_⟩
  simp

end StockFinality
