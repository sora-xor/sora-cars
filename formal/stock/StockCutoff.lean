import StockExecution
import StockWinners
import PayoutArithmetic

namespace StockCutoff
open StockExecution StockRows StockTick
open StockWinners (Tick Row atTick perf eligible selectRows winnerSlots slotNumber)

structure History where
  count : Nat
  masks : Nat → Array Nat
  removed : Slot → Option Tick

/-- Published terminal results use the removal sidecar through and including T. -/
def cut (h : History) (t : Nat) (i : Slot) := atTick t (h.removed i)

theorem exactBoundary (h : History) (i : Slot) (t : Tick)
    (removed : h.removed i = some t) : cut h t.val i = some t := by
  simp [cut,atTick,removed]

theorem laterIgnored (h : History) (i : Slot) (k : Nat) (t : Tick)
    (removed : h.removed i = some t) (later : k < t.val) : cut h k i = none := by
  simp [cut,atTick,removed,Option.filter, Nat.not_le.mpr later]

theorem earlierCut (h : History) (t k : Nat) (hk : k ≤ t) (s : Slot) :
    cut h k s = atTick k (cut h t s) := by
  unfold cut atTick
  cases h.removed s with
  | none => rfl
  | some u =>
    by_cases htu : u.val ≤ t
    · simp [Option.filter,htu]
    · have hku : ¬u.val ≤ k := by omega
      simp [Option.filter,htu,hku]

/-- Anchor snapshots precede removals at their own boundary. -/
def before (h : History) (t : Nat) (i : Slot) :=
  (h.removed i).filter (fun u => decide (u.val < t))

theorem anchorBoundary (h : History) (i : Slot) (t : Tick)
    (removed : h.removed i = some t) : before h t.val i = none ∧ cut h t.val i = some t := by
  exact ⟨by simp [before,removed],exactBoundary h i t removed⟩

theorem cutFromAnchor (h : History) (t k : Nat) (hk : k < t) (s : Slot) :
    cut h k s = atTick k (before h t s) := by
  unfold cut before atTick
  cases h.removed s with
  | none => rfl
  | some u =>
    by_cases htu : u.val < t
    · simp [Option.filter,htu]
    · have hku : ¬u.val ≤ k := by omega
      simp [Option.filter,htu,hku]

def inputs (c : Course) (h : History) : Schedule :=
  fun t => publicInputs c h.count t (h.masks t) (fun i => (cut h t i).isSome)

def rosterPairs (h : History) (t : Nat) (r : Words) :=
  (seats h.count).map (fun i => (r i, (cut h t i).isSome))

/-- Applies to admitted multiplayer races, with the final tick at 8100. -/
def terminal (h : History) (t : Nat) (r : Words) : Bool :=
  let roster := rosterPairs h t r
  t == 8100 || (t % 6 == 0 && (liveCount roster == 0 || decide (nEligible roster < 2)))

theorem terminalSpec (h : History) (t : Nat) (r : Words) :
    let roster := rosterPairs h t r
    terminal h t r = true ↔
    t = 8100 ∨ t % 6 = 0 ∧
      ((∀ p ∈ roster, p.1.done = true ∨ p.2 = true) ∨ nEligible roster < 2) := by
  dsimp only [terminal]
  simp only [Bool.or_eq_true,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq]
  have boundary := terminalBoundary (rosterPairs h t r)
  grind

def runWords (c : Course) (h : History) (i : Nat) :=
  packed (runState (inputs c h) (orderedPairs h.count) (goal c) i)

/-- All nonterminal rows advance once. The last row receives its own removal
    sidecar even though there is no driving step from that row. -/
def accepts (c : Course) (h : History) (t : Nat) (r : Nat → Words) : Prop :=
  t ≤ 8100 ∧ same (r 0) (packed grid) ∧
  (∀ i, i < t → terminal h i (r i) = false ∧
    rowOK (inputs c h) (orderedPairs h.count) (goal c) i (r i) (r (i+1))) ∧
  terminal h t (r t)

theorem reachable (c : Course) (h : History) (t : Nat) (r : Nat → Words)
    (ok : accepts c h t r) (i : Nat) (hi : i ≤ t) : r i = runWords c h i :=
  exactReplay _ _ _ (goalBounds c).1 t r ok.2.1 (fun k a => (ok.2.2.1 k a).2) i hi

theorem firstTerminal (c : Course) (h : History) (t : Nat) (r : Nat → Words)
    (ok : accepts c h t r) :
    terminal h t (runWords c h t) ∧ ∀ k, k < t → terminal h k (runWords c h k) = false := by
  constructor
  · rw [← reachable c h t r ok t (Nat.le_refl _)]
    exact ok.2.2.2
  · intro k hk
    rw [← reachable c h t r ok k (Nat.le_of_lt hk)]
    exact (ok.2.2.1 k hk).1

/-- Every complete input history has an earliest terminal tick no later than the cap. -/
theorem completeRun (c : Course) (h : History) : ∃ t, accepts c h t (runWords c h) := by
  suffices ∀ n, n ≤ 8100 → terminal h n (runWords c h n) →
      ∃ t, accepts c h t (runWords c h) from this 8100 (by decide) (by simp [terminal])
  intro n
  induction n using Nat.strongRecOn with
  | ind n ih =>
    intro bound done
    by_cases earlier : ∃ k, k < n ∧ terminal h k (runWords c h k)
    · obtain ⟨k,lt,yes⟩ := earlier
      exact ih k lt (by omega) yes
    refine ⟨n,bound,(sameIff ..).mpr rfl,?_,done⟩
    intro k lt
    constructor
    · apply Bool.eq_false_iff.mpr
      exact fun yes => earlier ⟨k,lt,yes⟩
    · apply (sameIff ..).mpr
      exact (stepExact _ _ _ (goalBounds c).1 k).symm

theorem uniqueResult (c : Course) (h : History) (t t' : Nat) (r r' : Nat → Words)
    (ok : accepts c h t r) (other : accepts c h t' r') : t = t' ∧ r t = r' t' := by
  obtain ⟨atT,beforeT⟩ := firstTerminal _ _ _ _ ok
  obtain ⟨atU,beforeU⟩ := firstTerminal _ _ _ _ other
  have sameTick : t = t' := by
    rcases Nat.lt_trichotomy t t' with lt|eq|gt
    · have := beforeU t lt; simp [atT] at this
    · exact eq
    · have := beforeT t' gt; simp [atU] at this
  exact ⟨sameTick, by rw [reachable _ _ _ _ ok t (Nat.le_refl _),
    reachable _ _ _ _ other t' (Nat.le_refl _), sameTick]⟩

/-- This condition allows arbitrary later controls and removals. -/
structure SameThrough (h g : History) (t : Nat) : Prop where
  roster : h.count = g.count
  drives : ∀ k, k < t → h.masks k = g.masks k
  removals : cut h t = cut g t

theorem sameCuts {h g : History} {t : Nat} (same : SameThrough h g t)
    (k : Nat) (hk : k ≤ t) : cut h k = cut g k := by
  funext s
  rw [earlierCut h t k hk, earlierCut g t k hk,same.removals]

theorem tailCannotChangeRun (c : Course) (h g : History) (t : Nat) (r : Nat → Words)
    (ok : accepts c h t r) (same : SameThrough h g t) : accepts c g t r := by
  have ends (k : Nat) (hk : k ≤ t) : terminal h k (r k) = terminal g k (r k) := by
    simp only [terminal,rosterPairs,same.roster,sameCuts same k hk]
    rfl
  refine ⟨ok.1,ok.2.1,?_,(ends t (Nat.le_refl _)).symm.trans ok.2.2.2⟩
  intro i hi
  obtain ⟨go,step⟩ := ok.2.2.1 i hi
  have feeds : inputs c h i = inputs c g i := by
    simp only [inputs,same.roster,same.drives i hi,sameCuts same i (Nat.le_of_lt hi)]
  refine ⟨(ends i (Nat.le_of_lt hi)).symm.trans go,?_⟩
  simpa only [rowOK,advance,feeds,same.roster] using step

/-- A checkpoint can be recomputed using only history strictly before its tick.
    The register vector is unchanged by the removals that affect eligibility at k. -/
theorem checkpointThrough (c : Course) (h g : History) (t k : Nat) (r : Nat → Words)
    (ok : accepts c h t r) (inside : k ≤ t) (count : h.count = g.count)
    (masks : ∀ i, i < k → h.masks i = g.masks i)
    (prior : before h k = before g k) : r k = runWords c g k := by
  refine exactReplay _ _ _ (goalBounds c).1 k r ok.2.1 ?_ k (Nat.le_refl _)
  intro i hi
  have cutEq : cut h i = cut g i := by
    funext s
    rw [cutFromAnchor h k i hi,cutFromAnchor g k i hi,prior]
  have feeds : inputs c h i = inputs c g i := by
    simp only [inputs,count,masks i hi,cutEq]
  simpa only [rowOK,advance,feeds,count] using (ok.2.2.1 i (by omega)).2

/-- Pack the checked race registers in the order type used by the winner proof. -/
def performanceOf (s : Slot) (a : Reg) : Row :=
  let finish := if a.done then some (⟨a.stamp % (2^32), Nat.mod_lt _ (by decide)⟩ : Tick) else none
  ⟨s,finish,none,⟨(a.p + 9223372036854775808).toNat % (2^64), Nat.mod_lt _ (by decide)⟩⟩

def performanceRow (r : Words) (s : Slot) := performanceOf s (r s)

theorem exactPerformance (c : Course) (h : History) (t : Nat) (r : Nat → Words)
    (ok : accepts c h t r) (s : Slot) :
    let row := performanceRow (r t) s
    let car := runState (inputs c h) (orderedPairs h.count) (goal c) t s
    StockWinners.mm row.progress = car.p ∧ row.finish.map Fin.val = car.finish := by
  rw [reachable _ _ _ _ ok t (Nat.le_refl _)]
  dsimp only [performanceRow,runWords,packed]
  generalize eq : runState (inputs c h) (orderedPairs h.count) (goal c) t s = a
  have bounds := goalBounds c
  have limit := ok.1
  have valid := reachableValid (inputs c h) (orderedPairs h.count) (goal c) bounds.1 t s
  rw [eq] at valid
  obtain ⟨lo,hi,_,_,_,_,_,_,_,_,stamp⟩ := valid
  have small : (a.p + 9223372036854775808).toNat < 2^64 := by omega
  cases done : a.finish with
  | none => simp [performanceOf,StockWinners.mm,pack,done,Nat.mod_eq_of_lt small]; omega
  | some k =>
    have := stamp k done
    have hk : k < 2^32 := by omega
    simp [performanceOf,StockWinners.mm,pack,done,Nat.mod_eq_of_lt small,Nat.mod_eq_of_lt hk]
    omega

def ranked (h : History) (t : Nat) (r : Words) :=
  ((seats h.count).map (performanceRow r)).map (StockWinners.update (cut h t))

def selected (h : History) (t : Nat) (r : Words) :=
  selectRows (t == 8100) (eligible (ranked h t r))

theorem terminalWinners (h : History) (t : Nat) (r : Words) (wins : List Row)
    (ok : selected h t r = some wins) (slot : Nat) :
    slot ∈ winnerSlots wins ↔
      ∃ i ∈ seats h.count, i.val = slot ∧ (cut h t i).isNone ∧
        ∀ j ∈ seats h.count, (cut h t j).isNone →
          perf (performanceRow r i) ≤ perf (performanceRow r j) := by
  rw [StockWinners.economicWinnerIff _ _ _ _ ok slot]
  constructor
  · rintro ⟨a, ha, slot, active, lowest⟩
    obtain ⟨i,hi,rfl⟩ := List.mem_map.mp ha
    exact ⟨i,hi,slot,active,fun j hj hj' =>
       lowest _ (List.mem_map.mpr ⟨j,hj,rfl⟩) hj'⟩
  · rintro ⟨i,hi,slot,active,lowest⟩
    refine ⟨performanceRow r i, List.mem_map.mpr ⟨i,hi,rfl⟩, slot,active,?_⟩
    intro a ha alive
    obtain ⟨j,hj,rfl⟩ := List.mem_map.mp ha
    exact lowest j hj alive

/-- Unit amounts for each original slot on refund, or each ordered winning slot.
    Stake units are integers at the asset's fixed quantum. -/
def orderedShares {α : Type} (count stake : Nat) (wins : List α) : List Nat :=
  match wins with
  | [] => List.replicate count stake
  | _::_ =>
    let pool := count * stake
    StockPayout.distribute (pool / wins.length) wins.length (pool % wins.length)

def awards (count stake : Nat) (wins : List Row) := orderedShares count stake wins

theorem poolConserved (count stake : Nat) (wins : List Row) :
    (awards count stake wins).sum = count * stake := by
  cases wins with
  | nil => simp [awards,orderedShares,List.sum_replicate_nat]
  | cons a as => exact (StockPayout.winners (count * stake) (as.length+1) (by omega)).2.1

theorem tailCannotChangePayout (h g : History) (t stake : Nat) (r : Words)
    (same : SameThrough h g t) :
    (selected h t r).map (fun wins => (winnerSlots wins,awards h.count stake wins)) =
    (selected g t r).map (fun wins => (winnerSlots wins,awards g.count stake wins)) := by
  simp only [selected,ranked,same.roster,same.removals]

end StockCutoff
