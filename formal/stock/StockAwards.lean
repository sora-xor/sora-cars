import StockCutoff

namespace StockCutoff
open StockRows StockExecution StockTick
open StockWinners (Row eligible selectRows winnerSlots slotNumber)

theorem numberEligible (h : History) (t : Nat) (r : Words) :
    (eligible (ranked h t r)).length = nEligible (rosterPairs h t r) := by
  let roster := ranked h t r
  let order := fun a b : Row => decide (StockWinners.rank a ≤ StockWinners.rank b)
  have p := (List.mergeSort_perm roster order).filter (fun a => a.dnf.isNone)
  refine p.length_eq.trans ?_
  simp only [roster,ranked,nEligible,rosterPairs,List.filter_map,List.length_map,
    Function.comp_def,performanceRow,performanceOf,StockWinners.update]
  have isNone (v : Option StockWinners.Tick) : v.isNone = !v.isSome := by cases v <;> rfl
  simp only [isNone]

theorem selectedAtTerminal (h : History) (t : Nat) (r : Words)
    (done : terminal h t r) : ∃ wins, selected h t r = some wins := by
  cases eq : selected h t r with
  | some wins => exact ⟨wins,rfl⟩
  | none =>
    have bad := (StockWinners.rejectionExact _ _ (StockWinners.eligibleOrdered _)).mp eq
    obtain ⟨cap, many, unfinished⟩ := bad
    rw [numberEligible] at many
    have live : liveCount (rosterPairs h t r) ≠ 0 := by
      have pos : 0 < (eligible (ranked h t r)).length := by rw [numberEligible]; omega
      obtain ⟨a, ha⟩ := List.exists_mem_of_ne_nil _ (List.length_pos_iff.mp pos)
      have running := unfinished a ha
      obtain ⟨inRoster,active⟩ := (StockWinners.eligibleMem _ _).mp ha
      obtain ⟨row,hr,rfl⟩ := List.mem_map.mp inRoster
      obtain ⟨i,hi,rfl⟩ := List.mem_map.mp hr
      apply (liveCountNonzero _).mpr
      refine ⟨(r i,(cut h t i).isSome),List.mem_map.mpr ⟨i,hi,rfl⟩,?_,?_⟩
      · cases isDone : (r i).done with
        | false => rfl
        | true => simp [StockWinners.update,performanceRow,performanceOf,isDone] at running
      · change (cut h t i).isNone = true at active
        cases absent : cut h t i <;> simp_all
    have := (terminalSpec h t r).mp done
    have cannot := (terminalBoundary _).mp ⟨many,live⟩
    simp_all

theorem strictlyOrdered (h : History) (t : Nat) (r : Words) (wins : List Row)
    (ok : selected h t r = some wins) :
    (winnerSlots wins).Pairwise (· < ·) := by
  apply StockWinners.winnerSlotsStrict _ _ _ _ ok
  have unique : ((List.finRange 8).map Fin.val).Nodup := by decide
  have sub : (seats h.count).Sublist (List.finRange 8) := List.filter_sublist
  have result := List.Nodup.sublist (sub.map Fin.val) unique
  simpa only [ranked,List.map_map,Function.comp_def,StockWinners.update,
    performanceRow,performanceOf,slotNumber] using result

theorem refundExactly (h : History) (t : Nat) (r : Words) (wins : List Row)
    (ok : selected h t r = some wins) :
    wins = [] ↔ ∀ i ∈ seats h.count, (cut h t i).isNone = false := by
  rw [StockWinners.emptyExactlyNoEligible _ _ _ ok]
  simp only [ranked,List.forall_mem_map]
  rfl

/-- All original slots receive refunds or all and only the winning slots receive
    their ordered shares. The sum is preserved down to the last payout unit. -/
theorem resultAndPayout (c : Course) (h : History) (t stake : Nat) (r : Nat → Words)
    (ok : accepts c h t r) :
    ∃ wins, selected h t (r t) = some wins ∧
      (winnerSlots wins).Pairwise (· < ·) ∧
      (wins = [] ↔ ∀ i ∈ seats h.count, (cut h t i).isNone = false) ∧
      (awards h.count stake wins).sum = h.count * stake := by
  obtain ⟨wins,chosen⟩ := selectedAtTerminal _ _ _ ok.2.2.2
  exact ⟨wins,chosen,strictlyOrdered _ _ _ _ chosen,
    refundExactly _ _ _ _ chosen,poolConserved _ _ _⟩

theorem orderedRemainder (count stake : Nat) (wins : List Row) (positive : 0 < wins.length) :
    let pool := count * stake
    let q := pool / wins.length
    let r := pool % wins.length
    orderedShares count stake (winnerSlots wins) = awards count stake wins ∧
    awards count stake wins = List.replicate r (q+1) ++ List.replicate (wins.length-r) q := by
  have len : (winnerSlots wins).length = wins.length := by
    simp [winnerSlots]
  have equal : ∀ (slots : List Nat), slots.length = wins.length →
      orderedShares count stake slots = awards count stake wins := by
    intro slots same
    cases slots <;> cases wins <;> simp_all [orderedShares,awards]
  refine ⟨equal _ len,?_⟩
  cases wins with
  | nil => simp at positive
  | cons a as => exact (StockPayout.winners (count * stake) _ positive).2.2

/-- A sole winner receives each item. Ties and refunds preserve ownership. -/
def itemRecipient (winners : List Nat) (depositor : Nat) : Nat :=
  match winners with
  | [s] => s
  | _ => depositor

theorem itemPolicy (slots : List Nat) (owner : Nat) :
    itemRecipient slots owner ≠ owner ↔ ∃ s, slots = [s] ∧ s ≠ owner := by
  cases slots with
  | nil => simp [itemRecipient]
  | cons a rest => cases rest <;> simp [itemRecipient]

end StockCutoff
